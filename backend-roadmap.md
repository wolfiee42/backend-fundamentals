# Backend Developer Roadmap — Built for You

**Calibrated to:** Node.js (Express/Nest) · you've shipped a real app and worked in a team codebase · SQL is your weak spot (basic ORM queries) · ~3–5 focused hours/week.

**What this changes vs. a generic roadmap:**
- I'm *not* going to make you "learn to deploy" — you've done it. Instead you'll deepen *what* you deploy and *how you know it's healthy*.
- Databases get **extra weight**. It's the gap between where you are and "competent," and it's the layer most junior devs stay shaky on longest.
- At 3–5 hrs/week, we optimize ruthlessly for the 20% that matters. Each topic has a *stop line* — the point where you know enough to move on and come back later.
- You learn by building, so every topic ends in code you write, not docs you read.

Pace guide: each phase below is scoped to roughly **2–4 weeks** at your hours. The whole thing is a **~6–8 month** arc if you stay steady. That's fine. Depth beats speed.

---

## Part 0 — The Mental Model (read this first, twice)

Before any topic makes sense, you need the movie of a single request playing in your head. Here it is, concretely. Imagine a user clicks "Add to cart" in a browser and your Node API handles it.

**1. The client has a URL: `https://api.myshop.com/cart/items`.** The browser needs an IP address, not a name. It asks **DNS** — a chain of lookups (browser cache → OS → your ISP's resolver → authoritative nameserver) — that resolves `api.myshop.com` to something like `52.9.14.3`. *Nothing about your code runs yet.* This is pure internet plumbing, and when it's misconfigured your app looks "down" while being perfectly healthy.

**2. TCP + TLS handshake.** The browser opens a TCP connection to that IP on port 443, then does the **TLS** handshake: it verifies your server's certificate (proving `api.myshop.com` is really you) and negotiates an encryption key. From here everything is encrypted — that's the *S* in HTTPS. If your cert expires, this step fails and users get a scary warning before your code is ever consulted.

**3. The HTTP request arrives.** Now a structured text message crosses the wire:
```
POST /cart/items HTTP/1.1
Host: api.myshop.com
Authorization: Bearer eyJhbGc...
Content-Type: application/json
Cookie: session=abc123

{ "productId": 987, "qty": 2 }
```
That's it — a **method** (POST), a **path**, **headers** (who you are, what format), and a **body**. Your entire job as a backend dev is: *take one of these, do the right thing, send one back.*

**4. It hits infrastructure before your app.** In production the request usually lands on a **load balancer / reverse proxy** (nginx, or a cloud LB) that terminates TLS and forwards it to one of several copies of your Node process. This is *why* you'll later care that your app is stateless — any copy must be able to handle any request.

**5. Your Node server receives it.** Express/Nest parses the raw HTTP into a `req` object and runs it through a **middleware pipeline** — an ordered chain of functions. Typical order: log the request → parse the JSON body → check **CORS** → **authenticate** (validate that `Bearer` token / session cookie → figure out *who* this is) → **authorize** (is this user allowed to touch this cart?) → **validate** the body (`qty` must be a positive integer). Each middleware can either pass control on or short-circuit with an error. This pipeline *is* your app's spine.

**6. The route handler runs your business logic.** Now the actual decision: "add 2 of product 987 to user 42's cart." This is where a well-structured app separates concerns — the **route** just orchestrates; a **service** holds the rule ("can't add more than stock on hand"); a **repository/data layer** talks to the database. Junior code smashes all three into the route handler. Learning to split them is a big part of this roadmap.

**7. The database call.** Your service asks the data layer: read the product's stock, read or create the cart row, insert a cart-item row. Under the hood your ORM (Prisma/TypeORM/Sequelize) turns your method calls into **SQL** and opens a connection from a **pool** (a fixed set of reusable DB connections — you never open one per request; you'd exhaust the DB). If two of these operations must both succeed or both fail (decrement stock *and* add item), you wrap them in a **transaction**. This is the layer you're weakest on, and it's where real systems live or die.

**8. Caching (maybe before the DB).** For hot, rarely-changing reads (the product's name and price), you might check **Redis** first and only hit the database on a miss. Done right this is the cheapest performance win you'll ever get. Done wrong it's the source of "why is it showing the old price?" bugs. Note *where* it sits: between your logic and the slow thing.

**9. Slow work gets deferred.** Adding to cart should feel instant. But maybe you also want to send an abandoned-cart email later, or recompute recommendations. You do *not* do that inside the request. You drop a **job onto a queue** (BullMQ/Redis) and a separate **worker** process picks it up seconds later. The request returns immediately; the slow work happens off the **request path**. Understanding this split is what separates snappy apps from ones that time out.

**10. The response travels back.** Your handler builds a response — `201 Created`, a JSON body of the updated cart — and it flows back *up* the middleware pipeline (logging middleware records the status and duration), through the load balancer, back through the encrypted TLS tunnel, to the browser. The whole round trip ideally took 50–200ms.

**11. You find out if it broke — before the user tells you.** In production every step above emits **logs**, **metrics** (request rate, error rate, latency), and **traces**. When the error rate spikes at 2am, that's how you know. "Ship & operate" isn't an afterthought; it's the sense organ for everything above.

**Keep this movie in your head.** Every phase below is really just *zooming into one frame of this movie*. When you study auth, you're at step 5. When you study transactions, step 7. When something confuses you, ask: *which frame am I in?* That single question will resolve most of your "I don't see how this fits" feeling.

---

## The Phases

Order matters, and here's the logic of it: you build **outward from a single request working correctly** (fundamentals → APIs → data), then **outward from correct to fast and resilient** (auth → caching → queues → real-time), then **outward from "works on my machine" to "works in production and I can see it"** (ship & operate). Each phase assumes the one before.

---

### Phase 1 — Fundamentals: How the Back-end Actually Works
*~2 weeks. Why first: everything else is a detail inside the request/response movie. If this is fuzzy, nothing on top of it will be solid.*

**1.1 Request/response & HTTP**
- *What it is:* The text-message protocol from the mental model — methods, paths, headers, body, status codes.
- *Problem it solves:* A universal contract so any client and any server can talk without knowing each other's internals.
- *The 20%:* Methods `GET/POST/PUT/PATCH/DELETE` and their intent (safe vs. idempotent vs. neither). Status codes that actually matter: `200/201/204`, `301/302/304`, `400/401/403/404/409/422`, `500/502/503`. Headers you'll touch daily: `Content-Type`, `Authorization`, `Cache-Control`, `Set-Cookie`. What "idempotent" means and why PUT is and POST isn't.
- *Exercise:* Skip the framework. Build a raw HTTP server with Node's built-in `http` module (no Express) that handles `GET /health` → `200` and `POST /echo` → returns the body back. Then hit it with `curl -v` and *read the raw request and response lines*. You want to see the protocol naked once.

**1.2 Cookies, sessions & state**
- *What it is:* HTTP is stateless — each request is an amnesiac. Cookies + sessions are how "logged in" survives across requests.
- *Problem it solves:* Without it, the user would re-authenticate on every single click.
- *The 20%:* The cookie round-trip (`Set-Cookie` → browser stores → sends back automatically); session-in-a-store vs. token-in-the-request (the two families you'll pick between in Phase 4); cookie flags `HttpOnly`, `Secure`, `SameSite` and what attack each one blunts.
- *Exercise:* Add a `POST /login` that sets a signed cookie and a `GET /me` that reads it and says who you are. Delete the cookie by hand in dev tools and watch `/me` break.

**1.3 The wires underneath (DNS, TLS, SMTP)**
- *What it is:* The internet plumbing from steps 1–2 of the mental model, plus how email actually sends.
- *Problem it solves:* Explains a whole class of "the app is down but the code is fine" incidents — expired certs, bad DNS records, emails silently landing in spam.
- *The 20%:* DNS record types you'll edit in real life (`A`, `CNAME`, `MX`, `TXT`); what TLS proves and why certs expire; for email, *don't* run your own SMTP — know that deliverability depends on `SPF`/`DKIM`/`DMARC` and use a provider (Resend/SES/Postmark).
- *Exercise:* Run `dig api.github.com`, `nslookup`, and `curl -vI https://github.com`. Find the TLS cert's expiry in the output. You're not memorizing — you're making these boxes concrete.

**Stop line:** You can narrate the mental model out loud from memory and explain any status code you get back.

---

### Phase 2 — APIs & App Structure
*~3 weeks. Why here: now that one request works, make many requests hang together as a coherent, maintainable API. This is the skill you'll use literally every day.*

**2.1 REST design**
- *What it is:* A convention for naming and shaping HTTP APIs around *resources* (nouns) and methods (verbs).
- *Problem it solves:* Consistency. A well-designed REST API is predictable — other devs (and future-you) can guess the endpoints.
- *The 20%:* Resource-oriented URLs (`/users/42/orders`, not `/getUserOrders`); map verbs to CRUD; use status codes honestly; design good request/response bodies; pagination, filtering, and versioning (`/v1/`) as the three things you'll wish you'd planned for. Know when REST is the wrong tool (that's Alex Hyett's "Advanced APIs" — GraphQL/gRPC — which you can defer).
- *Exercise:* Design and build a `/notes` CRUD API in Express *and* rebuild the same thing in Nest. Doing both teaches you what the framework is doing for you.

**2.2 App structure & separation of concerns**
- *What it is:* Splitting code into layers — route/controller (HTTP), service (business rules), repository (data access).
- *Problem it solves:* The #1 thing that makes codebases rot. When logic lives in route handlers, you can't test it, reuse it, or find it.
- *The 20%:* The controller→service→repository split; **dependency injection** (Nest gives you this for free — understand *why* it exists: swappable, testable dependencies); keeping HTTP concerns out of your business logic; a sane folder structure by feature, not by type.
- *Exercise:* Take your `/notes` API and refactor it so the route handler is ~5 lines that call a service, and the service calls a repository. Then write one unit test for the service *without spinning up the HTTP server* — if you can't, your layers aren't actually separated.

**2.3 Validation & error handling**
- *What it is:* Rejecting bad input at the door and turning failures into correct status codes.
- *Problem it solves:* "Never trust the client." Unvalidated input is both a bug factory and a security hole.
- *The 20%:* Schema validation with Zod (or Nest's `class-validator`); one centralized error-handling middleware so you're not `try/catch`-ing in every route; mapping error types to `400/404/409/422`.
- *Exercise:* Add Zod validation to `POST /notes` and a global error handler. Send garbage bodies with curl and confirm you get clean `422`s, never a `500` stack trace.

**Stop line:** You can build a clean, layered, validated CRUD API from an empty folder without copying an old project.

---

### Phase 3 — Databases *(your priority phase — give it extra time)*
*~4 weeks. Why here: your API is only as good as the data layer under it, and this is your weakest link. The ORM has been hiding SQL from you; now we pull the curtain back. Getting genuinely comfortable here is the single biggest level-up available to you.*

**3.1 Relational modeling & SQL you write by hand**
- *What it is:* Tables, rows, relationships (one-to-many, many-to-many via join tables), and the SQL to query them.
- *Problem it solves:* Your ORM writes SQL you can't read, which means you can't debug slow queries, data bugs, or design a schema well. This is the ceiling on your competence right now.
- *The 20%:* `SELECT ... JOIN ... WHERE ... GROUP BY ... ORDER BY ... LIMIT`; the three relationship shapes and how to model them; **normalization** to ~3rd normal form (and when to denormalize on purpose); foreign keys and what they enforce.
- *Exercise:* **Turn the ORM off.** Spin up Postgres in Docker, connect with `psql`, and by hand write the schema + queries for a small blog (users, posts, comments, tags with a many-to-many). Answer real questions in raw SQL: "top 5 users by comment count," "posts with no comments." *This one exercise will move you more than anything else in the roadmap.*

**3.2 Indexes & query performance**
- *What it is:* An index is a lookup structure that turns a full-table scan into a fast seek.
- *Problem it solves:* The difference between a query that's 2ms and 2000ms. The most common production performance problem, period.
- *The 20%:* What an index is (a B-tree, conceptually — a sorted signpost); when they help (WHERE/JOIN/ORDER BY columns) and their cost (slower writes, disk); reading `EXPLAIN ANALYZE`; spotting the **N+1 query problem** (your ORM firing 1 + N queries in a loop — the classic ORM trap you're most exposed to).
- *Exercise:* Load ~100k rows, run a query on an unindexed column, `EXPLAIN ANALYZE` it, add the index, and measure again. Then deliberately write an N+1 bug with your ORM, catch it in the query log, and fix it with an eager join.

**3.3 Transactions & ACID**
- *What it is:* Grouping multiple statements so they all commit or all roll back.
- *Problem it solves:* Data corruption from partial failures — money debited but not credited, stock decremented but order not created.
- *The 20%:* `BEGIN/COMMIT/ROLLBACK`; what ACID actually guarantees; where you *need* a transaction (any multi-step write that must be all-or-nothing); a working sense of isolation levels and race conditions (you don't need to master every anomaly yet — just know they exist and why you'd raise the isolation level).
- *Exercise:* Write a `transfer(from, to, amount)` function. Make it fail halfway *without* a transaction and watch money vanish. Wrap it in a transaction and watch the rollback save you.

**3.4 SQL vs. NoSQL (know the tradeoff, don't chase it)**
- *What it is:* Relational (Postgres) vs. document/key-value (MongoDB/DynamoDB/Redis) stores.
- *Problem it solves:* Choosing the right tool — but for you the lesson is mostly *"reach for Postgres by default, and know the few cases you wouldn't."*
- *The 20%:* When document stores earn their place (flexible schema, huge scale, simple access patterns) and the costs (weaker consistency, you hand-roll joins). Don't rabbit-hole here — one afternoon of reading, not a project.

**Stop line:** You can design a normalized schema on a whiteboard, write the JOINs by hand, explain why a query is slow from its `EXPLAIN`, and know when you need a transaction. If you're here, you've closed your biggest gap.

---

### Phase 4 — Auth & Security
*~3 weeks. Why here: you now have data worth protecting, and endpoints that must know who's calling. Auth without an API and data underneath is abstract; now it's concrete.*

**4.1 Authentication vs. Authorization**
- *What it is:* AuthN = *who are you*; AuthZ = *what are you allowed to do*. Two different questions people constantly conflate.
- *Problem it solves:* Every multi-user app needs both, and mixing them up is how you get security holes.
- *The 20%:* Password hashing with bcrypt/argon2 (**never** store or "encrypt" passwords — hash them); the two session families from Phase 1 (server-side sessions vs. stateless **JWT**) and the real tradeoff (revocation vs. statelessness); role/permission checks as authorization middleware.
- *Exercise:* Build register/login with hashed passwords, issue a JWT on login, and protect a route with auth middleware that rejects missing/expired tokens with `401`. Then add a `role` check that returns `403` when a normal user hits an admin route.

**4.2 OAuth & "log in with Google"**
- *What it is:* A delegation protocol so users log in via a third party without giving you their password.
- *Problem it solves:* You offload identity to Google/GitHub and users skip yet another password.
- *The 20%:* The authorization-code flow at a conceptual level (redirect → consent → code → token); why you almost always use a library (Passport/Auth.js), never hand-roll it. Understand the flow; don't implement it from scratch.
- *Exercise:* Add "Log in with GitHub" to your app using Passport. Trace the redirects in your browser's network tab so the flow isn't magic.

**4.3 The security baseline you can't skip**
- *What it is:* The handful of attacks that hit ordinary CRUD apps.
- *Problem it solves:* Being the easy target. You don't need to be a security researcher; you need to not fall to the top-5 OWASP issues.
- *The 20%:* SQL injection (and why parameterized queries/ORMs stop it — connects straight back to Phase 3), XSS, CSRF (and how `SameSite` cookies help — callback to Phase 1), secrets in env vars not code, HTTPS everywhere, rate limiting. Skim the OWASP Top 10 once.
- *Exercise:* Deliberately write a SQL-injectable raw query, exploit it yourself with a crafted input, then fix it with parameterization. Add rate limiting to `/login`.

**Stop line:** You can explain where auth sits in the middleware pipeline, hash a password correctly, protect routes by role, and name the attack each security measure prevents.

---

### Phase 5 — Caching
*~2 weeks. Why here: correctness first (Phases 1–4), *then* speed. Caching before your data layer is solid just hides bugs. Now you can make the correct thing fast.*

- *What it is:* Storing the result of expensive work close by so you don't redo it. From the mental model: it sits *between your logic and the slow thing*.
- *Problem it solves:* The cheapest performance you'll ever buy — turning repeated DB hits into microsecond memory reads.
- *The 20%:* The layers (in-memory per-process vs. shared **Redis**); **cache-aside** pattern (check cache → miss → hit DB → populate cache); **TTLs** (expiry); and the hard part everyone underestimates — **invalidation** (how the cache learns the underlying data changed). "There are only two hard things in CS: cache invalidation and naming things" is a real warning, not a joke. Know what's *safe* to cache (rarely-changing, tolerant of slight staleness) vs. what isn't (a bank balance).
- *Exercise:* Add Redis cache-aside to a hot read endpoint (e.g. `GET /products/:id`). Measure latency before/after. Then update a product and watch it serve *stale* data — now add invalidation and fix it. Feeling that bug yourself is the whole lesson.

**Stop line:** You can explain cache-aside, pick a sane TTL, and articulate why invalidation is the dangerous part.

---

### Phase 6 — Queues & Background Work
*~2–3 weeks. Why here: you've made reads fast (caching); now make writes and slow work not block the user. This is step 9 of the mental model — moving work *off the request path*.*

- *What it is:* A queue holds jobs; separate **worker** processes consume them asynchronously.
- *Problem it solves:* Slow or unreliable work (sending email, processing an upload, calling a flaky third-party API) shouldn't make the user wait or fail their request.
- *The 20%:* Producer/consumer model; **idempotency** (a job may run twice — design so that's safe); **retries with backoff** and **dead-letter queues** (where hopeless jobs go); knowing what belongs on a queue (anything slow, external, or retriable) vs. what stays inline (anything the user needs in the response). In Node this is BullMQ on Redis.
- *Exercise:* Add a `POST /reports` endpoint that returns `202 Accepted` immediately and drops a job on a BullMQ queue; a worker generates the report and marks it done. Make the job fail on purpose and watch it retry, then land in the dead-letter queue.

**Stop line:** You can decide correctly whether a piece of work goes inline or on a queue, and explain why jobs must be idempotent.

---

### Phase 7 — Real-time
*~2 weeks. Why here: it's the specialized case — when the *server* needs to talk first, breaking the request/response assumption every earlier phase relied on. Learn it last of the "building" phases because it's the exception, not the rule.*

- *What it is:* Server-push instead of client-pull. Two tools: **Server-Sent Events** (one-way, server→client) and **WebSockets** (two-way, persistent connection).
- *Problem it solves:* Live updates — chat, notifications, dashboards, presence — where polling would be wasteful or too slow.
- *The 20%:* SSE vs. WebSockets and how to choose (need two-way? WebSockets; just streaming updates down? SSE is simpler); the stateful-connection problem (WebSockets break the "any server handles any request" rule from the mental model — you now need sticky sessions or a Redis pub/sub backplane to scale across processes). Don't reach for real-time when polling every few seconds would do.
- *Exercise:* Build a live notification feed: one endpoint opens an SSE stream, another `POST` triggers a message that appears instantly in a connected browser tab. Then rebuild it with WebSockets (socket.io) and feel the difference.

**Stop line:** You can choose SSE vs. WebSockets for a given feature and explain why real-time complicates horizontal scaling.

---

### Phase 8 — Ship & Operate
*~3 weeks. Why last: you can't meaningfully operate a system until there's a full system to operate. You've deployed before, so this phase is about going from "it's live" to "I know it's healthy and I sleep at night."*

**8.1 Containers & environments**
- *What it is:* Docker packages your app + its dependencies so it runs identically everywhere.
- *Problem it solves:* "Works on my machine." Also makes local dev (Postgres + Redis + your app) reproducible with one command.
- *The 20%:* Writing a Dockerfile for a Node app; `docker-compose` to run app + Postgres + Redis together locally; environment config via env vars (12-factor); the difference between dev/staging/prod configs.
- *Exercise:* Dockerize your capstone and bring up the whole stack (app + Postgres + Redis) with a single `docker compose up`.

**8.2 CI/CD**
- *What it is:* Automated pipeline: on every push, run tests → build → deploy.
- *Problem it solves:* Manual deploys are slow and error-prone; a pipeline makes shipping boring and safe.
- *The 20%:* A GitHub Actions workflow that runs your tests and lint on every PR and deploys on merge to main; the idea of gating deploys on green tests. (This is where a bit of **testing** pays off — you don't need 100% coverage, but you need a few integration tests the pipeline can run.)
- *Exercise:* Write a GitHub Actions workflow that runs your test suite on every push and auto-deploys to Render/Railway/Fly on merge.

**8.3 Observability: logging, error tracking, metrics**
- *What it is:* The sense organs from step 11 of the mental model.
- *Problem it solves:* Knowing it broke *before users tell you*, and being able to answer "what happened?" after.
- *The 20%:* **Structured logging** (JSON logs with a request ID you can trace across the pipeline — Pino in Node) not `console.log`; **error tracking** (Sentry) so exceptions come to you with stack traces; the golden signals — request **rate**, **error** rate, **latency** (p95/p99, not average); health-check endpoints. You don't need Prometheus/Grafana/Datadog mastery yet — know that metrics + dashboards + alerts are the goal.
- *Exercise:* Add Pino structured logging with a per-request ID threaded through your layers, wire up Sentry, throw a deliberate error in prod, and watch it show up with full context.

**Stop line:** Your capstone builds and deploys automatically on push, and when you deliberately break it, you find out from your tooling — not by refreshing the page.

---

## The Capstone — "Shipd": a URL-shortener + link analytics service

One project that forces every phase to touch every other. Ambitious but scoped for 3–5 hrs/week over ~4–6 weeks after you've worked through the phases (or built incrementally *as* you go — recommended).

**What it does:** Users sign up, create short links (`shipd.io/abc → long URL`), and see analytics on clicks. Simple enough to finish, rich enough to exercise the whole stack.

How each phase shows up:
- **Fundamentals:** the redirect endpoint is a pure HTTP lesson — `GET /abc` → `301` to the target. Real status codes with real consequences (301 vs 302 changes browser caching).
- **APIs & structure:** CRUD for links, layered controller→service→repository, Zod validation on link creation.
- **Databases:** `users`, `links`, `clicks` tables; a JOIN-heavy analytics query ("clicks per link per day"); an **index** on the short-code column (every redirect queries it — this *must* be fast); a **transaction** when creating a link + its initial metadata.
- **Auth:** register/login with hashed passwords + JWT; users only see and edit their own links (authorization).
- **Caching:** the redirect path is your hottest read — cache short-code → URL in Redis so redirects don't hit Postgres every time. Handle invalidation when a link is edited or deleted.
- **Queues:** don't record the click analytics inline (it slows the redirect) — drop a "click event" job on a queue and let a worker write it. Idempotency and retries matter here.
- **Real-time:** a live dashboard where click counts tick up via SSE as they happen.
- **Ship & operate:** Dockerized (app + Postgres + Redis), GitHub Actions CI/CD, Pino logs + Sentry, a `/health` endpoint, and a latency metric on the redirect path.

If you build "Shipd" and can explain every decision in it, you are a competent backend developer. That's the actual finish line — not a certificate, a system you understand top to bottom.

---

## Self-Assessment Checklists

Tick these honestly. If you can't, that's your signal to revisit — not to feel bad. "Can you explain it to someone else" is the real test.

**Phase 1 — Fundamentals**
- [ ] I can narrate a request from URL to response from memory, naming DNS, TLS, the middleware pipeline, and the return trip.
- [ ] Given a status code (409, 422, 502…), I can say what it means and a case that produces it.
- [ ] I can explain why HTTP is stateless and how cookies/sessions add "memory."

**Phase 2 — APIs & structure**
- [ ] I can build a layered, validated CRUD API from an empty folder.
- [ ] My business logic can be unit-tested without starting an HTTP server.
- [ ] Bad input returns a clean 4xx, never a 500 stack trace.

**Phase 3 — Databases**
- [ ] I can design a normalized schema (incl. a many-to-many) on a whiteboard.
- [ ] I can write multi-table JOINs and aggregations *by hand*, no ORM.
- [ ] I can read `EXPLAIN ANALYZE`, spot a missing index, and spot an N+1.
- [ ] I know exactly when I need a transaction and can write one.

**Phase 4 — Auth & security**
- [ ] I hash passwords (never store/encrypt) and can explain sessions vs. JWT tradeoffs.
- [ ] I protect routes by authentication *and* authorization (401 vs. 403).
- [ ] I can name the attack each of parameterized queries, HttpOnly cookies, and rate limiting prevents.

**Phase 5 — Caching**
- [ ] I can implement cache-aside and pick a defensible TTL.
- [ ] I can explain why invalidation is the hard part and what's unsafe to cache.

**Phase 6 — Queues**
- [ ] Given a task, I can correctly decide inline vs. queued.
- [ ] I can explain idempotency, retries/backoff, and dead-letter queues.

**Phase 7 — Real-time**
- [ ] I can choose SSE vs. WebSockets for a feature and justify it.
- [ ] I can explain why persistent connections complicate scaling.

**Phase 8 — Ship & operate**
- [ ] My app runs via `docker compose up` and deploys via CI on push.
- [ ] I have structured logs, error tracking, and a health check — and I'd learn of an outage from tooling, not a user.

---

## Where I Agree and Differ from Your Two References

**The webinar slide ("Back-end for Non-backend," 9 topics):** My phases map almost 1:1 onto it — that ordering (How the back-end works → Wires → APIs → Databases → Auth → Caching → Real-time → Queues → Ship & operate) is sound, and I've kept it. **Two deliberate changes:** (1) I put **Auth & Security *after* APIs & Databases**, where the slide lists it third — because auth is concrete only once you have endpoints and data to protect. (2) I swapped the order of **Caching before Queues** (the slide implies caching, then real-time, then queues); I teach *reads-fast (cache) → writes-off-path (queues) → real-time last* because real-time is the exception case and best learned once the normal path is solid. Otherwise the slide is an excellent skeleton and I've fleshed it out with the "what breaks without it" and hands-on exercises you asked for.

**Alex Hyett's roadmap:** It's broader and aimed at "all the way to senior," so it's a *superset* of what you need now. Where we **agree**: language → coding principles → APIs → RDBMS → ORMs → caching → testing → CI/CD → cloud → monitoring is the same spine. His RDBMS section (indexes, normalization, ACID, SQL syntax) strongly reinforces my decision to make databases your priority phase.

Where I **differ for your situation:**
- **Deliberately deferred** (great for senior, noise for you right now): Software Architecture (microservices, CQRS, event sourcing, DDD), Advanced APIs (gRPC, GraphQL, HATEOAS), Infrastructure-as-Code (Terraform/Pulumi), Kubernetes, and the full cloud-provider matrix. At 3–5 hrs/week these are months of detour from the competence you actually want. Bookmark them for *after* the capstone.
- **I front-load hands-on SQL harder than he does.** His roadmap lists ORMs as a peer to raw SQL; for you specifically, I want you writing SQL *without* the ORM first, precisely because the ORM is what's currently capping your growth.
- **I fold his separate "Testing," "Logging," and "Monitoring" nodes into Phase 8 (Ship & Operate)** as a practical minimum rather than standalone deep dives — you need *enough* testing to gate CI and *enough* observability to sleep, not mastery of K6 and the ELK stack yet.
- **His "Getting Help / Linux commands / Git" fundamentals** — you've shipped and worked in a team, so I assume you have these. If Git beyond `add/commit/push` (rebase, resolving conflicts, bisect) is shaky, spend an evening there; it's not worth a phase for you.

Net: same map, but pruned to the trunk and re-sequenced so each phase is *concrete* when you reach it, given that you already ship code but need the connective tissue and a real databases foundation.

---

*Built as your backend mentor. The order is deliberate; the exercises are the point. Read theory only as far as you need to do the next exercise.*
