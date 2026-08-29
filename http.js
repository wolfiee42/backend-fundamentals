const http = require("http");

const server = http.createServer((req, res) => {
  console.log(`Method: ${req.method}`);
  res.writeHead(200, { "Content-Type": "text/plain" });
  res.end("hello\n");
});

server.listen(4050, () => {
  console.log("Server running on http://localhost:4050");
});
