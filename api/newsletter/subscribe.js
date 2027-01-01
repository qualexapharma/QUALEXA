import { createHash, randomBytes } from "node:crypto";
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

/** Inscrit ou réactive une adresse après consentement explicite. */
export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return respond(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" });
  }
  if (!isSameOrigin(req)) return respond(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
  if (!process.env.DATABASE_URL) return respond(res, 503, { ok: false, error: "NEWSLETTER_SERVICE_UNAVAILABLE" });

  const body = typeof req.body === "string" ? (() => { try { return JSON.parse(req.body); } catch { return {}; } })() : (req.body || {});
  const email = String(body.email || "").trim().toLowerCase();
  if (body.website) return respond(res, 200, { ok: true });
  if (body.consent !== true) return respond(res, 400, { ok: false, error: "CONSENT_REQUIRED" });
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return respond(res, 400, { ok: false, error: "EMAIL_INVALID" });
  }

  try {
    const token = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(token).digest("hex");
    const sql = neon(process.env.DATABASE_URL);
    await sql`
      INSERT INTO public.newsletter_subscribers
        (email, status, consent_at, subscribed_at, unsubscribed_at, unsubscribe_token_hash, source, updated_at)
      VALUES
        (${email}, 'subscribed', now(), now(), NULL, ${tokenHash}, 'website', now())
      ON CONFLICT (email) DO UPDATE SET
        status = 'subscribed',
        consent_at = EXCLUDED.consent_at,
        subscribed_at = now(),
        unsubscribed_at = NULL,
        unsubscribe_token_hash = EXCLUDED.unsubscribe_token_hash,
        updated_at = now()
    `;
    return respond(res, 201, { ok: true, unsubscribeToken: token });
  } catch (error) {
    console.error("[QUALEXA NEWSLETTER] Subscription failed", error?.code || "DATABASE_ERROR");
    return respond(res, 503, { ok: false, error: "NEWSLETTER_SERVICE_UNAVAILABLE" });
  }
}
