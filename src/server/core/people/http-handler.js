/**
 * QUALEXA CORE — routes HTTP Profils / Messagerie.
 * V1.0.0 — handler Web Request/Response à monter dans un serveur authentifié.
 * Ne jamais exposer directement le repository PostgreSQL au navigateur.
 */
import { createCorePeopleServices } from "../../../core/people/people-service.js";

const json = (payload, status = 200) => new Response(JSON.stringify(payload), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});

function statusFor(error) {
  const code = String(error?.message || "");
  if (code === "CORE_AUTHENTICATED_USER_REQUIRED") return 401;
  if (code.includes("FORBIDDEN") || code.includes("ACTOR_MISMATCH") || code.includes("COMPANY_MISMATCH")) return 403;
  if (code.includes("NOT_FOUND")) return 404;
  if (code.includes("INVALID") || code.includes("REQUIRED") || code.includes("TOO_LONG") || code.includes("MUST_EXIST") || code.includes("RECIPIENT_NOT_AVAILABLE") || error instanceof SyntaxError || error instanceof URIError) return 400;
  if (code.includes("UNAVAILABLE") || code.includes("INCOMPLETE")) return 503;
  return 500;
}

function pagination(url) {
  const page = Number(url.searchParams.get("page") || 1);
  const pageSize = Number(url.searchParams.get("pageSize") || 20);
  return { page, pageSize };
}

export function createCorePeopleHttpHandler({ repository, getContext, verifyCsrf } = {}) {
  if (!repository || typeof getContext !== "function" || typeof verifyCsrf !== "function") {
    throw new TypeError("CORE_PEOPLE_HTTP_DEPENDENCIES_REQUIRED");
  }
  const people = createCorePeopleServices({ repository, getContext });

  return async function handleCorePeopleRequest(request) {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "");
    const method = request.method.toUpperCase();
    try {
      const context = await getContext();
      if (!context?.user?.id) return json({ error: "AUTHENTICATION_REQUIRED" }, 401);
      if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
        const csrfOk = await verifyCsrf(request, context);
        if (!csrfOk) return json({ error: "CSRF_VALIDATION_FAILED" }, 403);
      }

      if (path === "/api/core/people/profile" && method === "GET") {
        return json({ data: await people.profile.get() });
      }
      if (path === "/api/core/people/profile" && method === "PUT") {
        const body = await request.json();
        return json({ data: await people.profile.update(body) });
      }
      if (path === "/api/core/people/avatar" && method === "POST") {
        const form = await request.formData();
        const file = form.get("avatar");
        if (!file || typeof file.arrayBuffer !== "function") return json({ error: "AVATAR_FILE_REQUIRED" }, 400);
        if (file.size > 2 * 1024 * 1024) return json({ error: "CORE_AVATAR_SIZE_INVALID" }, 400);
        const uploaded = await people.profile.uploadAvatar(file);
        return json({ data: uploaded }, 201);
      }
      if (path === "/api/core/people/messages/inbox" && method === "GET") {
        return json({ data: await people.messaging.listInbox(pagination(url)) });
      }
      if (path === "/api/core/people/messages/sent" && method === "GET") {
        return json({ data: await people.messaging.listSent(pagination(url)) });
      }
      if (path === "/api/core/people/messages" && method === "POST") {
        const body = await request.json();
        return json({ data: await people.messaging.send(body) }, 201);
      }
      const messageRead = path.match(/^\/api\/core\/people\/messages\/([^/]+)\/read$/);
      if (messageRead && method === "PATCH") {
        return json({ data: await people.messaging.markRead(decodeURIComponent(messageRead[1])) });
      }
      if (path === "/api/core/people/notifications" && method === "GET") {
        return json({ data: await people.notifications.list(pagination(url)) });
      }
      const notificationRead = path.match(/^\/api\/core\/people\/notifications\/([^/]+)\/read$/);
      if (notificationRead && method === "PATCH") {
        return json({ data: await people.notifications.markRead(decodeURIComponent(notificationRead[1])) });
      }
      return json({ error: "ROUTE_NOT_FOUND" }, 404);
    } catch (error) {
      const status = statusFor(error);
      // Les détails techniques ne sont jamais renvoyés au client en cas d'erreur serveur.
      const message = status >= 500 ? "CORE_SERVICE_TEMPORARILY_UNAVAILABLE" : String(error.message || "REQUEST_INVALID");
      return json({ error: message }, status);
    }
  };
}
