import { createHash } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const COOKIE="__Host-qualexa_session";
function parseCookies(header="") {
  return Object.fromEntries(String(header).split(";").map(part=>{const i=part.indexOf("=");return i<0?["",""]:[part.slice(0,i).trim(),part.slice(i+1).trim()];}).filter(([key])=>key));
}
export default async function handler(req,res) {
  if(req.method!=="GET"){res.setHeader("allow","GET");return res.status(405).json({ok:false,error:"METHOD_NOT_ALLOWED"});}
  res.setHeader("cache-control","no-store");
  const token=parseCookies(req.headers.cookie||"")[COOKIE];
  if(!token||!process.env.DATABASE_URL)return res.status(401).json({ok:false,error:"AUTHENTICATION_REQUIRED"});
  const hash=createHash("sha256").update(token).digest("hex"),sql=neon(process.env.DATABASE_URL);
  const rows=await sql`
    SELECT u.id,u.username,u.full_name,u.email,u.role,
      COALESCE(u.company_id,(SELECT id FROM public.companies WHERE active=TRUE ORDER BY name LIMIT 1)) AS company_id,
      c.name AS company_name,u.structure_id,s.name AS structure_name,u.department,u.site_id
    FROM public.user_sessions us JOIN public.users u ON u.id=us.user_id
    LEFT JOIN public.companies c ON c.id=COALESCE(u.company_id,(SELECT id FROM public.companies WHERE active=TRUE ORDER BY name LIMIT 1))
    LEFT JOIN public.structures s ON s.id=u.structure_id AND s.company_id=u.company_id
    WHERE us.token_hash=${hash} AND us.revoked_at IS NULL AND us.expires_at>NOW() AND u.active=TRUE
    LIMIT 1
  `;
  if(!rows[0])return res.status(401).json({ok:false,error:"SESSION_EXPIRED"});
  const roleRows=await sql`SELECT role_code FROM public.core_user_roles WHERE user_id=${rows[0].id} ORDER BY role_code`;
  const permissionRows=await sql`SELECT category,can_create,can_update FROM public.core_master_data_permissions WHERE user_id=${rows[0].id}`;
  const masterDataPermissions=Object.fromEntries(permissionRows.map(row=>[row.category,{create:row.can_create===true,update:row.can_update===true}]));
  const user={...rows[0],roles:[...new Set([rows[0].role,...roleRows.map(x=>x.role_code)].filter(Boolean))],master_data_permissions:masterDataPermissions};
  delete user.role_code;
  await sql`UPDATE public.user_sessions SET last_seen_at=NOW() WHERE token_hash=${hash}`;
  return res.status(200).json({ok:true,user});
}
