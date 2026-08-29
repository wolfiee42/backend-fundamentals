const http = require("http");
const { url } = require("inspector/promises");
const { type } = require("os");
const { title } = require("process");

let links = [
  {
    id: 1,
    url: "https://example.com",
    title: "Example",
  },
  {
    id: 2,
    url: "https://anthropic.com",
    title: "Anthropic",
  },
];

let nextId = 3;

const server = http.createServer((req, res) => {
  if (req.method === "GET") {
    if (req.url === "/health") {
      console.log(`Method: ${req.method}   URL: ${req.url}`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ status: "ok" }));
    }

    if (req.url === "/links") {
      console.log(`Method: ${req.method}   URL: ${req.url}`);
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify(links));
    }

    if (req.url.startsWith("/links/")) {
      console.log(`Method: ${req.method}   URL: ${req.url}`);

      const idPart = req.url.slice("/links/".length);
      const link = links.find((e) => e.id == idPart);

      if (!link) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end(JSON.stringify({ error: "link not found" }));
        return;
      }

      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify(link));
      return;
    }
  } else if (req.method === "POST") {
    if (req.url === "/links") {
      console.log(`Method: ${req.method}   URL: ${req.url}`);

      let body = "";

      // data dont come all at one time, it comes once at a time.
      req.on("data", (chucks) => {
        body += chucks.toString();
      });

      req.on("end", () => {
        let newLinkData;

        try {
          newLinkData = JSON.parse(body);
        } catch (err) {
          res.writeHead(400, { "content-type": "application/json" });
          res.end({ error: "Invalid JSON format." });
        }

        const newLink = {
          id: nextId,
          url: newLinkData.url,
          title: newLinkData.title,
        };

        nextId += 1;

        links.push(newLink);

        const location = `/links/${newLink.id}`;

        res.writeHead(201, {
          "content-type": "application/json",
          location: location,
        });
        res.end(JSON.stringify(newLink));
        return;
      });
    }
  } else if (req.method === "PUT") {
    if (req.url.startsWith("/links/")) {
      console.log(`Method: ${req.method}   URL: ${req.url}`);

      // 1. parse the body
      let body = "";

      req.on("data", (chucks) => {
        body += chucks;
      });

      let newLinkData;
      req.on("end", () => {
        try {
          newLinkData = JSON.parse(body);
        } catch (err) {
          res.writeHead(400, { error: err });
          res.end();
          return;
        }
        // 2. parse the id
        const idPath = req.url.slice("/links/".length);

        // 3. get the link with that id
        let link = links.find((l) => l.id == idPath);

        if (!link) {
          res.writeHead(404, { error: "Link not found" });
          res.end();
          return;
        }

        // 4. start processing
        link = { ...link, ...newLinkData };

        // 5. process links
        links[idPath - 1] = link;

        // 6. return properly
        res.writeHead(200, { "content-type": "application/json" });
        res.end(JSON.stringify(links));
        return;
      });
    }
  } else if (req.method === "DELETE") {
    if (req.url) {

    }
  }
});

server.listen(4050, () => {
  console.log("Server running on http://localhost:4050");
});
