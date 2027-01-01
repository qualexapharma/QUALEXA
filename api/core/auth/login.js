import { createHash, randomBytes } from "node:crypto";
import argon2 from "argon2";
import { neon } from "@neondatabase/serverless";

const COOKIE = "__Host-qualexa_session";
const CSRF_COOKIE = "__Host-qualexa_csrf";
const SESSION_SECONDS = 8 * 60 * 60;

function respond(res, status, payload, headers = {}) {
  res.status(status);
  res.setHeader("content-type", "application/json; charset=utf-8");
  res.setHeader("cache-control", "no-store");
  res.setHeader("x-content-type-options", "nosniff");
  for (const [key, value] of Object.entries(headers)) res.setHeader(key, value);
  return res.end(JSON.stringify(payload));
}

function sameOrigin(req) {
  const origin = req.headers.origin;
  const host = req.headers.host;
  if (!origin || !host) return false;
  try { return new URL(origin).host.toLowerCase() === String(host).toLowerCase(); }
  catch { return false; }
}

function cookie(name, value, maxAge) {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
}

function csrfCookie(value, maxAge) {
  return `${CSRF_COOKIE}=${value}; Path=/; Max-Age=${maxAge}; Secure; SameSite=Strict`;
}

function bodyOf(req) {
  if (req.body && typeof req.body === "object") return req.body;
  if (typeof req.body === "string") { try { return JSON.parse(req.body); } catch { return {}; } }
  return {};
}

export default async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("allow", "POST");
    return respond(res, 405, { ok: false, error: "METHOD_NOT_ALLOWED" });
  }
  if (!sameOrigin(req)) return respond(res, 403, { ok: false, error: "ORIGIN_NOT_ALLOWED" });
  if (!process.env.DATABASE_URL) return respond(res, 503, { ok: false, error: "CORE_AUTH_UNAVAILABLE" });

  const body = bodyOf(req);
  const username = String(body.username || "").trim().toLowerCase();
  const password = String(body.password || "");
  if (!username || username.length > 120 || !password || password.length > 512) {
    return respond(res, 400, { ok: false, error: "CREDENTIALS_INVALID" });
  }

  const forwarded = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "unknown").split(",")[0].trim();
  const attemptKey = createHash("sha256").update(forwarded + "|" + username).digest("hex");
  const sql = neon(process.env.DATABASE_URL);
  const attempts = await sql`SELECT failed_attempts, locked_until FROM public.core_auth_login_attempts WHERE key_hash = ${attemptKey} LIMIT 1`;
  if (attempts[0]?.locked_until && new Date(attempts[0].locked_until).getTime() > Date.now()) {
    const retry = Math.max(1, Math.ceil((new Date(attempts[0].locked_until).getTime() - Date.now()) / 1000));
    return respond(res, 429, { ok: false, error: "LOGIN_TEMPORARILY_LOCKED" }, { "retry-after": String(retry) });
  }

  const rows = await sql`
    SELECT u.id,u.username,u.password_hash,u.full_name,u.email,u.role,
      COALESCE(u.company_id,(SELECT id FROM public.companies WHERE active=TRUE ORDER BY name LIMIT 1)) AS company_id,
      u.structure_id,u.department,u.site_id,u.active,
      c.name AS company_name,s.name AS structure_name
    FROM public.users u
    LEFT JOIN public.companies c ON c.id=COALESCE(u.company_id,(SELECT id FROM public.companies WHERE active=TRUE ORDER BY name LIMIT 1))
    LEFT JOIN public.structures s ON s.id=u.structure_id AND s.company_id=u.company_id
    WHERE lower(u.username)=${username} LIMIT 1
  `;
  const account = rows[0];
  let valid = false;
  if (account?.active && account.password_hash) {
    try { valid = await argon2.verify(account.password_hash, password); } catch { valid = false; }
  }

  if (!valid) {
    await sql`
      INSERT INTO public.core_auth_login_attempts(key_hash,failed_attempts,locked_until,updated_at)
      VALUES (
        ${attemptKey},
        1,
        CASE WHEN 1 >= 5 THEN NOW() + INTERVAL '15 minutes' ELSE NULL END,
        NOW()
      )
      ON CONFLICT (key_hash) DO UPDATE SET
        failed_attempts = CASE
          WHEN public.core_auth_login_attempts.locked_until IS NOT NULL
            AND public.core_auth_login_attempts.locked_until <= NOW() THEN 1
          ELSE public.core_auth_login_attempts.failed_attempts + 1
        END,
        locked_until = CASE
          WHEN (CASE
            WHEN public.core_auth_login_attempts.locked_until IS NOT NULL
              AND public.core_auth_login_attempts.locked_until <= NOW() THEN 1
            ELSE public.core_auth_login_attempts.failed_attempts + 1
          END) >= 5 THEN NOW() + INTERVAL '15 minutes'
          ELSE NULL
        END,
        updated_at = NOW()
    `;
    return respond(res, 401, { ok: false, error: "IDENTIFIANT_OU_MOT_DE_PASSE_INCORRECT" });
  }

  await sql`UPDATE public.core_auth_login_attempts SET failed_attempts=0,locked_until=NULL,updated_at=NOW() WHERE key_hash=${attemptKey}`;
  const token = randomBytes(32).toString("base64url");
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const csrf = randomBytes(24).toString("base64url");
  const sessionId = randomBytes(16).toString("hex");
  await sql`
    INSERT INTO public.user_sessions(id,user_id,token_hash,expires_at,user_agent)
    VALUES (${sessionId},${account.id},${tokenHash},NOW() + INTERVAL '8 hours',${String(req.headers["user-agent"] || "").slice(0,500)})
  `;
  const assignedRoles = await sql`SELECT role_code FROM public.core_user_roles WHERE user_id=${account.id} ORDER BY role_code`;
  const roles = [...new Set([account.role, ...assignedRoles.map(row => row.role_code)].filter(Boolean))];
  const permissionRows = await sql`SELECT category,can_create,can_update FROM public.core_master_data_permissions WHERE user_id=${account.id}`;
  const masterDataPermissions = Object.fromEntries(permissionRows.map(row=>[row.category,{create:row.can_create===true,update:row.can_update===true}]));
  const user = {
    id: account.id, username: account.username, full_name: account.full_name, email: account.email,
    role: account.role, roles, company_id: account.company_id, structure_id: account.structure_id,
    department: account.department, site_id: account.site_id, company_name: account.company_name,
    structure_name: account.structure_name, master_data_permissions: masterDataPermissions
  };
  return respond(res, 200, { ok: true, user }, {
    "set-cookie": [cookie(COOKIE, token, SESSION_SECONDS), csrfCookie(csrf, SESSION_SECONDS)]
  });
}
