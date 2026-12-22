import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL(".", import.meta.url)));
const port = Number(process.env.PORT || 3000);
const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

function send(res, status, body, contentType = "application/json; charset=utf-8") {
  res.writeHead(status, {
    "content-type": contentType,
    "cache-control": "no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy": "camera=(), microphone=(), geolocation=()"
  });
  res.end(body);
}

const server = createServer(async (req, res) => {
  const pathname = new URL(req.url || "/", "http://localhost").pathname;

  if (req.method !== "GET" && req.method !== "HEAD") {
    return send(res, 405, JSON.stringify({ error: "METHOD_NOT_ALLOWED" }));
  }
  if (pathname === "/healthz") {
    return send(res, 200, JSON.stringify({ status: "ok", service: "qualexa-web" }));
  }
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    return send(res, 503, JSON.stringify({
      error: "CORE_API_NOT_CONFIGURED",
      message: "Les services backend CORE ne sont pas encore raccordés à ce déploiement."
    }));
  }

  let decoded;
  try { decoded = decodeURIComponent(pathname); }
  catch { return send(res, 400, JSON.stringify({ error: "INVALID_PATH" })); }

  const relative = decoded === "/" ? "index.html" : decoded.replace(/^\/+/, "");
  let target = resolve(root, relative);
  if (target !== root && !target.startsWith(root + sep)) {
    return send(res, 403, JSON.stringify({ error: "FORBIDDEN" }));
  }

  try {
    const info = await stat(target);
    if (info.isDirectory()) target = resolve(target, "index.html");
    const body = await readFile(target);
    const contentType = types[extname(target).toLowerCase()] || "application/octet-stream";
    res.writeHead(200, {
      "content-type": contentType,
      "cache-control": extname(target) === ".html" ? "no-store" : "public, max-age=300",
      "x-content-type-options": "nosniff",
      "x-frame-options": "DENY",
      "referrer-policy": "strict-origin-when-cross-origin",
      "permissions-policy": "camera=(), microphone=(), geolocation=()"
    });
    res.end(req.method === "HEAD" ? undefined : body);
  } catch {
    if (extname(relative)) return send(res, 404, JSON.stringify({ error: "NOT_FOUND" }));
    try {
      const body = await readFile(resolve(root, "index.html"));
      return send(res, 200, body, "text/html; charset=utf-8");
    } catch {
      return send(res, 500, JSON.stringify({ error: "APPLICATION_ENTRYPOINT_MISSING" }));
    }
  }
});

server.listen(port, "0.0.0.0", () => {
  console.log(`QUALEXA web server listening on ${port}`);
});

for (const signal of ["SIGTERM", "SIGINT"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
