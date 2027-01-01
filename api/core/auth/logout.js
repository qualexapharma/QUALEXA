import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const COOKIE = "__Host-qualexa_session";
const CSRF_COOKIE = "__Host-qualexa_csrf";

function parseCookies(header = "") {
  return Object.fromEntries(String(header).split(";").map(part => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0,index).trim(), part.slice(index+1).trim()];
  }).filter(([key]) => key));
}
function sameOrigin(req) {
  try { return Boolean(req.headers.origin && req.headers.host && new URL(req.headers.origin).host.toLowerCase() === String(req.headers.host).toLowerCase()); }
  catch { return false; }
}
export default async function handler(req,res) {
  if (req.method !== "POST") { res.setHeader("allow","POST"); return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"}); }
  if (!sameOrigin(req)) return res.status(403).json({ok:false,error:"ORIGIN_NOT_ALLOWED"});
  const cookies=parseCookies(req.headers.cookie||"");
  const token=cookies[COOKIE];
  if (token && process.env.DATABASE_URL) {
    const hash=createHash("sha256").update(token).digest("hex");
    const sql=neon(process.env.DATABASE_URL);
    await sql`UPDATE public.user_sessions SET revoked_at=NOW() WHERE token_hash=${hash} AND revoked_at IS NULL`;
  }
  res.setHeader("cache-control","no-store");
  res.setHeader("set-cookie",[
    `${COOKIE}=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax`,
    `${CSRF_COOKIE}=; Path=/; Max-Age=0; Secure; SameSite=Strict`
  ]);
  return res.status(200).json({ok:true});
}
