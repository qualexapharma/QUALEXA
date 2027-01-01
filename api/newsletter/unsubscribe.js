import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

/** Retourne une réponse JSON sans exposer les détails internes de PostgreSQL. */
function respond(res, status, payload) {
  res.status(status).setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  return res.end(JSON.stringify(payload));
}

/** Vérifie que la requête provient du même domaine que l'API. */
function isSameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host.toLowerCase() === String(host).toLowerCase(); }
  catch { return false; }
}

/** Désactive une inscription à partir du jeton privé remis au navigateur inscrit. */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return respond(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" });
  }
  if (!isSameOrigin(req)) return respond(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
  if (!process.env.DATABASE_URL) return respond(res, 503, { ok: false, error: "NEWSLETTER_SERVICE_UNAVAILABLE" });

  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  const token = String(body.token || "");
  if (!/^[a-f0-9]{64}$/.test(token)) return respond(res, 400, { ok: false, error: "UNSUBSCRIBE_TOKEN_INVALID" });

  try {
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const sql = neon(process.env.DATABASE_URL);
    const rows = await sql`
      UPDATE public.newsletter_subscribers
      SET status = 'unsubscribed', unsubscribed_at = now(), updated_at = now()
      WHERE unsubscribe_token_hash = ${tokenHash} AND status = 'subscribed'
      RETURNING id
    `;
    if (!rows.length) return respond(res, 404, { ok: false, error: "SUBSCRIPTION_NOT_FOUND" });
    return respond(res, 200, { ok: true });
  } catch (error) {
    console.error("[QUALEXA NEWSLETTER] Unsubscribe failed", error?.code || "DATABASE_ERROR");
    return respond(res, 503, { ok: false, error: "NEWSLETTER_SERVICE_UNAVAILABLE" });
  }
}
