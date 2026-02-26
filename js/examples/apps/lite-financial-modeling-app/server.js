const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const PORT = Number(process.env.PORT) || 4173;
const PUBLIC_DIR = path.resolve(__dirname, "public");

const MIME_TYPES = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function resolveSafePath(baseDir, requestPath) {
  const normalizedPath = requestPath === "/" ? "/index.html" : requestPath;
  const fullPath = path.resolve(baseDir, `.${normalizedPath}`);
  const relativePath = path.relative(baseDir, fullPath);
  if (relativePath.startsWith("..") || path.isAbsolute(relativePath)) {
    return null;
  }
  return fullPath;
}

function sendTextResponse(response, statusCode, message) {
  response.writeHead(statusCode, { "Content-Type": "text/plain; charset=utf-8" });
  response.end(message);
}

const server = http.createServer(async (request, response) => {
  if (!request.url) {
    sendTextResponse(response, 400, "Bad request");
    return;
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    sendTextResponse(response, 405, "Method not allowed");
    return;
  }

  const requestUrl = new URL(request.url, "http://localhost");
  const filePath = resolveSafePath(PUBLIC_DIR, decodeURIComponent(requestUrl.pathname));
  if (!filePath) {
    sendTextResponse(response, 403, "Forbidden");
    return;
  }

  try {
    const fileContent = await fs.readFile(filePath);
    const fileExtension = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[fileExtension] || "application/octet-stream";
    response.writeHead(200, { "Content-Type": contentType });
    if (request.method === "GET") {
      response.end(fileContent);
      return;
    }
    response.end();
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
      sendTextResponse(response, 404, "Not found");
      return;
    }
    sendTextResponse(response, 500, "Unexpected server error");
  }
});

server.listen(PORT, () => {
  // Keep logging concise because this server is only for a local example app.
  // eslint-disable-next-line no-console
  console.log(`Lite financial modeling app is running on http://localhost:${PORT}`);
});
