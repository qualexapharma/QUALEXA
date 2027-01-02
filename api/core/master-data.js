import { createHash, randomUUID } from "node:crypto";
import { neon } from "@neondatabase/serverless";

const SESSION_COOKIE="__Host-qualexa_session";
const CSRF_COOKIE="__Host-qualexa_csrf";
const CATEGORIES=new Set(["equipment","products","batches","materials","packaging","other"]);
const GENERIC_CATEGORIES=new Set(["products","batches","materials","packaging","other"]);
const STATUS_MAP=new Map([["active","active"],["Actif","active"],["Disponible","active"],["En service","active"],["inactive","inactive"],["Inactif","inactive"],["Hors service","inactive"],["quarantined","quarantined"],["Quarantaine","quarantined"],["obsolete","obsolete"],["Obsolète","obsolete"]]);

function parseCookies(header="") {
  return Object.fromEntries(String(header).split(";").map(part=>{const i=part.indexOf("=");return i<0?["",""]:[part.slice(0,i).trim(),part.slice(i+1).trim()];}).filter(([key])=>key));
}
function sameOrigin(req) {
  try { return Boolean(req.headers.origin&&req.headers.host&&new URL(req.headers.origin).host.toLowerCase()===String(req.headers.host).toLowerCase()); }
  catch { return false; }
}
function verifyCsrf(req,cookies) {
  const token=cookies[CSRF_COOKIE];
  return sameOrigin(req)&&Boolean(token)&&String(req.headers["x-qualexa-csrf"]||"")===token;
}
function bodyOf(req) {
  if(req.body&&typeof req.body==="object")return req.body;
  if(typeof req.body==="string"){try{return JSON.parse(req.body);}catch{return {};}}
  return {};
}
function send(res,status,payload) {
  res.status(status).setHeader("content-type","application/json; charset=utf-8");
  res.setHeader("cache-control","no-store");
  res.setHeader("x-content-type-options","nosniff");
  return res.end(JSON.stringify(payload));
}
function statusOf(error) {
  if(error?.code==="23505")return 409;
  if(error?.code==="23503"||error?.code==="23514")return 400;
  const message=String(error?.message||"");
  if(message.includes("FORBIDDEN"))return 403;
  if(message.includes("NOT_FOUND"))return 404;
  if(message.includes("REQUIRED")||message.includes("INVALID")||message.includes("MISMATCH"))return 400;
  return 500;
}
function normalizeStatus(value) {
  const status=STATUS_MAP.get(String(value||"active"));
  if(!status)throw new Error("MASTER_DATA_STATUS_INVALID");
  return status;
}
function objectOrEmpty(value) {
  return value&&typeof value==="object"&&!Array.isArray(value)?value:{};
}

// Chaque requête métier s'exécute sous le rôle PostgreSQL non-BYPASSRLS
// avec le contexte utilisateur/entreprise/site attaché à la session validée.
function createScopedSql(baseSql,user,scope) {
  const role=user.roles.includes("global_admin")?"global_admin":
    user.roles.includes("structure_moderator")?"structure_moderator":
    user.roles.includes("quality_assurance")?"quality_assurance":String(user.role||"collaborator");
  return (strings,...values)=>{
    const query=baseSql(strings,...values);
    return baseSql.transaction([
      baseSql`SET LOCAL ROLE elogbook_app`,
      baseSql`SELECT
        set_config('app.user_id',${String(user.id)},true),
        set_config('app.company_id',${String(scope.companyId)},true),
        set_config('app.role',${role},true),
        set_config('app.department',${String(user.department||"")},true),
        set_config('app.structure_id',${String(user.structure_id||"")},true),
        set_config('app.site_id',${String(user.site_id||"")},true)`,
      query
    ]).then(results=>results[2]);
  };
}
function detailsOf(body,existing={}) {
  const reserved=new Set(["id","company_id","category","site_id","site_ids","structure_id","code","reference","lot_number","name","label","status","details","created_at","updated_at","created_by","updated_by","deleted_at"]);
  const extra=Object.fromEntries(Object.entries(body||{}).filter(([key])=>!reserved.has(key)));
  return {...objectOrEmpty(existing),...extra,...objectOrEmpty(body?.details)};
}

async function resolveSession(sql,req) {
  const token=parseCookies(req.headers.cookie||"")[SESSION_COOKIE];
  if(!token)return null;
  const hash=createHash("sha256").update(token).digest("hex");
  const rows=await sql`
    SELECT u.id,u.username,u.full_name,u.role,u.company_id,u.structure_id,u.department,u.site_id,u.active
    FROM public.user_sessions us JOIN public.users u ON u.id=us.user_id
    WHERE us.token_hash=${hash} AND us.revoked_at IS NULL AND us.expires_at>NOW() AND u.active=TRUE
    LIMIT 1
  `;
  if(!rows[0])return null;
  const roleRows=await sql`SELECT role_code FROM public.core_user_roles WHERE user_id=${rows[0].id}`;
  const roles=[...new Set([rows[0].role,...roleRows.map(row=>row.role_code)].filter(Boolean))];
  await sql`UPDATE public.user_sessions SET last_seen_at=NOW() WHERE token_hash=${hash}`;
  return {...rows[0],roles};
}

async function resolveScope(sql,user,requestedCompanyId) {
  const global= user.roles.includes("global_admin");
  let companyId=global?String(requestedCompanyId||user.company_id||""):String(user.company_id||"");
  if(global&&!companyId){
    const first=await sql`SELECT id FROM public.companies WHERE active=TRUE ORDER BY name LIMIT 1`;
    companyId=String(first[0]?.id||"");
  }
  if(!companyId)throw new Error("MASTER_DATA_COMPANY_CONTEXT_REQUIRED");
  if(!global&&companyId!==String(user.company_id))throw new Error("MASTER_DATA_COMPANY_SCOPE_FORBIDDEN");
  const companies=await sql`SELECT id FROM public.companies WHERE id=${companyId} AND active=TRUE LIMIT 1`;
  if(!companies[0])throw new Error("MASTER_DATA_COMPANY_NOT_FOUND");
  const moderator=global||user.roles.includes("structure_moderator");
  const structures=moderator?[]:await sql`
    SELECT structure_id FROM public.core_user_structure_access WHERE user_id=${user.id} AND company_id=${companyId}
  `;
  const sites=moderator?[]:await sql`
    SELECT site_id FROM public.core_user_site_access WHERE user_id=${user.id} AND company_id=${companyId}
  `;
  const allowedStructureIds=[...new Set([user.structure_id,...structures.map(row=>row.structure_id)].filter(Boolean).map(String))];
  const allowedSiteIds=[...new Set([user.site_id,...sites.map(row=>row.site_id)].filter(Boolean).map(String))];
  return {companyId,global,moderator,allowedStructureIds,allowedSiteIds};
}

async function canWrite(sql,user,scope,category,action) {
  if(scope.global)return true;
  // Une habilitation individuelle explicite prime sur les règles de rôle.
  const personal=await sql`
    SELECT can_create,can_update FROM public.core_master_data_permissions
    WHERE user_id=${user.id} AND company_id=${scope.companyId} AND category=${category} LIMIT 1
  `;
  const field=action==="create"?"can_create":"can_update";
  if(personal[0])return Boolean(personal[0][field]);
  const roleRows=await sql`
    SELECT p.can_create,p.can_update
    FROM public.core_user_roles ur
    JOIN public.core_role_master_data_permissions p
      ON p.role_code=ur.role_code AND p.company_id=${scope.companyId} AND p.category=${category}
    WHERE ur.user_id=${user.id}
    UNION ALL
    SELECT p.can_create,p.can_update
    FROM public.core_role_master_data_permissions p
    WHERE p.company_id=${scope.companyId} AND p.category=${category} AND p.role_code=${user.role}
  `;
  return roleRows.some(row=>Boolean(row[field]));
}

async function assertReferenceScope(sql,scope,body) {
  const siteId=body.site_id?String(body.site_id):null;
  const structureId=body.structure_id?String(body.structure_id):null;
  if(siteId&&!scope.global&&!scope.moderator&&!scope.allowedSiteIds.includes(siteId))throw new Error("MASTER_DATA_SITE_SCOPE_FORBIDDEN");
  if(structureId&&!scope.global&&!scope.moderator&&!scope.allowedStructureIds.includes(structureId))throw new Error("MASTER_DATA_STRUCTURE_SCOPE_FORBIDDEN");
  if(siteId){
    const rows=await sql`SELECT id FROM public.sites WHERE id=${siteId} AND company_id=${scope.companyId} AND active=TRUE LIMIT 1`;
    if(!rows[0])throw new Error("MASTER_DATA_SITE_COMPANY_MISMATCH");
  }
  if(structureId){
    const rows=await sql`SELECT id FROM public.structures WHERE id=${structureId} AND company_id=${scope.companyId} AND active=TRUE LIMIT 1`;
    if(!rows[0])throw new Error("MASTER_DATA_STRUCTURE_COMPANY_MISMATCH");
  }
  return {siteId,structureId};
}

function recordVisibleClause(scope,firstParameter) {
  const companyParam="$"+firstParameter;
  const siteParam="$"+(firstParameter+1);
  const moderatorParam="$"+(firstParameter+2);
  const structuresParam="$"+(firstParameter+3);
  return `company_id=${companyParam}
    AND (${siteParam}::text IS NULL OR site_id IS NULL OR site_id=${siteParam})
    AND (${moderatorParam}::boolean OR structure_id IS NULL OR structure_id=ANY(${structuresParam}::text[]))`;
}

async function listRecords(sql,category,scope) {
  if(category==="equipment"){
    return sql`
      SELECT id,company_id,structure_id,site_id,department,code,name,equipment_type,location,manufacturer,serial,status,
        clean_last_major_at,clean_valid_until,equipment_data,created_at,updated_at
      FROM public.equipment
      WHERE company_id=${scope.companyId}
        AND (${scope.global||scope.moderator} OR site_id=ANY(${scope.allowedSiteIds}::text[]))
        AND (${scope.moderator} OR structure_id IS NULL OR structure_id=ANY(${scope.allowedStructureIds}::text[]))
      ORDER BY name,code
    `;
  }
  const rows=await sql`
    SELECT id,company_id,category,structure_id,site_id,code,name,status,details,created_at,updated_at
    FROM public.core_master_data_records
    WHERE company_id=${scope.companyId} AND category=${category} AND deleted_at IS NULL
      AND (${scope.global||scope.moderator} OR site_id IS NULL OR site_id=ANY(${scope.allowedSiteIds}::text[]))
      AND (${scope.moderator} OR structure_id IS NULL OR structure_id=ANY(${scope.allowedStructureIds}::text[]))
    ORDER BY name,code
  `;
  return rows.map(row=>({...row,...objectOrEmpty(row.details)}));
}

async function createRecord(sql,user,scope,category,body) {
  const code=String(body.code||body.reference||body.lot_number||"").trim();
  const name=String(body.name||body.label||"").trim();
  if(!code||!name)throw new Error("MASTER_DATA_CODE_AND_NAME_REQUIRED");
  const refs=await assertReferenceScope(sql,scope,body);
  if(category==="batches"&&!refs.siteId)throw new Error("MASTER_DATA_BATCH_SITE_REQUIRED");
  if(category==="equipment"&&!refs.siteId)throw new Error("MASTER_DATA_EQUIPMENT_SITE_REQUIRED");
  const status=normalizeStatus(body.status);
  const details=detailsOf(body);
  if(category==="equipment"){
    const department=String(body.department||user.department||"").trim();
    if(!department)throw new Error("MASTER_DATA_EQUIPMENT_DEPARTMENT_REQUIRED");
    const equipmentType=String(body.equipment_type||"process");
    if(!["process","measurement"].includes(equipmentType))throw new Error("MASTER_DATA_EQUIPMENT_TYPE_INVALID");
    const rows=await sql`
      WITH created AS (
        INSERT INTO public.equipment(id,company_id,structure_id,site_id,department,code,name,equipment_type,location,manufacturer,serial,status,equipment_data)
        VALUES (${randomUUID()},${scope.companyId},${refs.structureId},${refs.siteId},${department},${code},${name},${equipmentType},
          ${body.location||null},${body.manufacturer||null},${body.serial||null},${String(body.status||"Disponible")},${JSON.stringify(details)}::jsonb)
        RETURNING *
      ), audited AS (
        INSERT INTO public.core_master_data_audit_events(company_id,site_id,actor_id,action,category,record_id,reason,after_data)
        SELECT company_id,site_id,${user.id},'CREATE','equipment',id,'Création depuis Enterprise Hub',to_jsonb(created) FROM created
        RETURNING id
      )
      SELECT created.* FROM created CROSS JOIN audited
    `;
    return rows[0];
  }
  const rows=await sql`
    WITH created AS (
      INSERT INTO public.core_master_data_records(id,company_id,category,site_id,structure_id,code,name,status,details,created_by,updated_by)
      VALUES (${randomUUID()},${scope.companyId},${category},${refs.siteId},${refs.structureId},${code},${name},${status},${JSON.stringify(details)}::jsonb,${user.id},${user.id})
      RETURNING *
    ), audited AS (
      INSERT INTO public.core_master_data_audit_events(company_id,site_id,actor_id,action,category,record_id,reason,after_data)
      SELECT company_id,site_id,${user.id},'CREATE',${category},id,'Création depuis Enterprise Hub',to_jsonb(created) FROM created
      RETURNING id
    )
    SELECT created.* FROM created CROSS JOIN audited
  `;
  return rows[0];
}

async function updateRecord(sql,user,scope,category,id,body) {
  const rows=category==="equipment"
    ? await sql`SELECT * FROM public.equipment WHERE id=${id} AND company_id=${scope.companyId}
        AND (${scope.global||scope.moderator} OR site_id=ANY(${scope.allowedSiteIds}::text[]))
        AND (${scope.moderator} OR structure_id IS NULL OR structure_id=ANY(${scope.allowedStructureIds}::text[])) LIMIT 1`
    : await sql`SELECT * FROM public.core_master_data_records WHERE id=${id} AND company_id=${scope.companyId}
        AND category=${category} AND deleted_at IS NULL
        AND (${scope.global||scope.moderator} OR site_id IS NULL OR site_id=ANY(${scope.allowedSiteIds}::text[]))
        AND (${scope.moderator} OR structure_id IS NULL OR structure_id=ANY(${scope.allowedStructureIds}::text[])) LIMIT 1`;
  const before=rows[0];
  if(!before)throw new Error("MASTER_DATA_RECORD_NOT_FOUND");
  const merged={...before,...body};
  const code=String(body.code??before.code??"").trim();
  const name=String(body.name??before.name??"").trim();
  if(!code||!name)throw new Error("MASTER_DATA_CODE_AND_NAME_REQUIRED");
  const refs=await assertReferenceScope(sql,scope,merged);
  if(category==="batches"&&!refs.siteId)throw new Error("MASTER_DATA_BATCH_SITE_REQUIRED");
  if(category==="equipment"&&!refs.siteId)throw new Error("MASTER_DATA_EQUIPMENT_SITE_REQUIRED");
  const status=normalizeStatus(body.status??before.status);
  const details=detailsOf(body,before.details??before.equipment_data);
  if(category==="equipment"){
    const department=String(body.department??before.department??"").trim();
    const equipmentType=String(body.equipment_type??before.equipment_type??"process");
    if(!department||!["process","measurement"].includes(equipmentType))throw new Error("MASTER_DATA_EQUIPMENT_FIELDS_INVALID");
    const updated=await sql`
      WITH changed AS (
        UPDATE public.equipment SET structure_id=${refs.structureId},site_id=${refs.siteId},department=${department},code=${code},name=${name},
          equipment_type=${equipmentType},location=${body.location??before.location??null},manufacturer=${body.manufacturer??before.manufacturer??null},
          serial=${body.serial??before.serial??null},status=${String(body.status??before.status??"Disponible")},
          equipment_data=${JSON.stringify(details)}::jsonb,updated_at=NOW()
        WHERE id=${id} AND company_id=${scope.companyId} RETURNING *
      ), audited AS (
        INSERT INTO public.core_master_data_audit_events(company_id,site_id,actor_id,action,category,record_id,reason,before_data,after_data)
        SELECT company_id,site_id,${user.id},'UPDATE','equipment',id,'Modification depuis Enterprise Hub',${JSON.stringify(before)}::jsonb,to_jsonb(changed) FROM changed
        RETURNING id
      )
      SELECT changed.* FROM changed CROSS JOIN audited
    `;
    if(!updated[0])throw new Error("MASTER_DATA_RECORD_NOT_FOUND");
    return updated[0];
  }
  const updated=await sql`
    WITH changed AS (
      UPDATE public.core_master_data_records SET site_id=${refs.siteId},structure_id=${refs.structureId},code=${code},name=${name},
        status=${status},details=${JSON.stringify(details)}::jsonb,updated_by=${user.id},updated_at=NOW()
      WHERE id=${id} AND company_id=${scope.companyId} AND category=${category} AND deleted_at IS NULL RETURNING *
    ), audited AS (
      INSERT INTO public.core_master_data_audit_events(company_id,site_id,actor_id,action,category,record_id,reason,before_data,after_data)
      SELECT company_id,site_id,${user.id},'UPDATE',${category},id,'Modification depuis Enterprise Hub',${JSON.stringify(before)}::jsonb,to_jsonb(changed) FROM changed
      RETURNING id
    )
    SELECT changed.* FROM changed CROSS JOIN audited
  `;
  if(!updated[0])throw new Error("MASTER_DATA_RECORD_NOT_FOUND");
  return updated[0];
}

async function listSites(sql,scope) {
  return sql`
    SELECT id,company_id,name,code,active,created_at,updated_at
    FROM public.sites WHERE company_id=${scope.companyId}
    ORDER BY name,code
  `;
}

async function createSite(sql,user,scope,body) {
  if(!scope.global&&!scope.moderator)throw new Error("MASTER_DATA_SITE_ADMIN_REQUIRED");
  const name=String(body.name||"").trim(),code=String(body.code||"").trim();
  if(!name||!code)throw new Error("MASTER_DATA_SITE_NAME_AND_CODE_REQUIRED");
  const rows=await sql`
    WITH created AS (
      INSERT INTO public.sites(id,company_id,name,code,active)
      VALUES(${randomUUID()},${scope.companyId},${name},${code},true) RETURNING *
    ), audited AS (
      INSERT INTO public.core_master_data_audit_events(company_id,actor_id,action,category,record_id,reason,after_data)
      SELECT company_id,${user.id},'CREATE','sites',id,'Création d’un site dans QUALEXA CORE',to_jsonb(created) FROM created
      RETURNING id
    )
    SELECT created.* FROM created CROSS JOIN audited
  `;
  return rows[0];
}

async function updateSite(sql,user,scope,id,body) {
  if(!scope.global&&!scope.moderator)throw new Error("MASTER_DATA_SITE_ADMIN_REQUIRED");
  const beforeRows=await sql`SELECT * FROM public.sites WHERE id=${id} AND company_id=${scope.companyId} LIMIT 1`;
  const before=beforeRows[0];
  if(!before)throw new Error("MASTER_DATA_SITE_NOT_FOUND");
  const name=String(body.name??before.name).trim(),code=String(body.code??before.code??"").trim();
  if(!name||!code)throw new Error("MASTER_DATA_SITE_NAME_AND_CODE_REQUIRED");
  const active=body.active===undefined?before.active:body.active===true;
  const rows=await sql`
    WITH changed AS (
      UPDATE public.sites SET name=${name},code=${code},active=${active},updated_at=NOW()
      WHERE id=${id} AND company_id=${scope.companyId} RETURNING *
    ), audited AS (
      INSERT INTO public.core_master_data_audit_events(company_id,actor_id,action,category,record_id,reason,before_data,after_data)
      SELECT company_id,${user.id},'UPDATE','sites',id,'Modification d’un site dans QUALEXA CORE',${JSON.stringify(before)}::jsonb,to_jsonb(changed) FROM changed
      RETURNING id
    )
    SELECT changed.* FROM changed CROSS JOIN audited
  `;
  if(!rows[0])throw new Error("MASTER_DATA_SITE_NOT_FOUND");
  return rows[0];
}

async function setUserSiteAccess(sql,user,scope,targetId,siteIds) {
  if(!scope.global&&!scope.moderator)throw new Error("MASTER_DATA_USER_ADMIN_REQUIRED");
  if(!Array.isArray(siteIds))throw new Error("MASTER_DATA_SITE_LIST_INVALID");
  const normalized=[...new Set(siteIds.map(value=>String(value||"").trim()).filter(Boolean))];
  const targets=await sql`SELECT id,role FROM public.users WHERE id=${targetId} AND company_id=${scope.companyId} LIMIT 1`;
  if(!targets[0])throw new Error("MASTER_DATA_USER_NOT_FOUND");
  const targetRoles=await sql`SELECT role_code FROM public.core_user_roles WHERE user_id=${targetId}`;
  if(!scope.global&&[targets[0].role,...targetRoles.map(row=>row.role_code)].some(role=>["global_admin","structure_moderator"].includes(role)))throw new Error("MASTER_DATA_ADMIN_PERMISSION_PROTECTED");
  const valid=await sql`SELECT id FROM public.sites WHERE company_id=${scope.companyId} AND active=TRUE AND id=ANY(${normalized}::text[])`;
  if(valid.length!==normalized.length)throw new Error("MASTER_DATA_SITE_COMPANY_MISMATCH");
  const rows=await sql`
    WITH desired AS MATERIALIZED (
      SELECT unnest(${normalized}::text[]) AS site_id
    ), removed AS (
      DELETE FROM public.core_user_site_access a
      WHERE a.user_id=${targetId} AND a.company_id=${scope.companyId}
        AND NOT EXISTS (SELECT 1 FROM desired d WHERE d.site_id=a.site_id)
      RETURNING a.site_id
    ), inserted AS (
      INSERT INTO public.core_user_site_access(user_id,company_id,site_id,granted_by)
      SELECT ${targetId},${scope.companyId},d.site_id,${user.id} FROM desired d
      ON CONFLICT(user_id,site_id) DO NOTHING
      RETURNING site_id
    ), audited AS (
      INSERT INTO public.core_master_data_audit_events(company_id,actor_id,action,category,record_id,reason,after_data)
      VALUES(${scope.companyId},${user.id},'PERMISSION_UPDATE','sites',${targetId},
        'Mise à jour des sites autorisés',jsonb_build_object('site_ids',${JSON.stringify(normalized)}::jsonb))
      RETURNING id
    )
    SELECT COALESCE((SELECT json_agg(site_id ORDER BY site_id) FROM desired),'[]'::json) AS site_ids
  `;
  return rows[0];
}

async function listCompanyUsers(sql,scope) {
  return sql`
    SELECT u.id,u.username,u.full_name,u.email,u.role,u.structure_id,u.department,u.site_id,u.active,
      COALESCE((SELECT json_agg(a.site_id ORDER BY a.site_id) FROM public.core_user_site_access a WHERE a.user_id=u.id AND a.company_id=${scope.companyId}),'[]'::json) AS site_ids,
      COALESCE((SELECT json_agg(role_code ORDER BY role_code) FROM (
        SELECT u.role AS role_code UNION SELECT r.role_code FROM public.core_user_roles r WHERE r.user_id=u.id
      ) assigned),'[]'::json) AS roles,
      COALESCE((SELECT json_object_agg(p.category,json_build_object('create',p.can_create,'update',p.can_update))
        FROM public.core_master_data_permissions p WHERE p.user_id=u.id),'{}'::json) AS master_data_permissions
    FROM public.users u WHERE u.company_id=${scope.companyId} AND u.active=TRUE
    ORDER BY u.full_name,u.username
  `;
}

export default async function handler(req,res) {
  const method=String(req.method||"GET").toUpperCase();
  if(!process.env.DATABASE_URL)return send(res,503,{ok:false,error:"CORE_MASTER_DATA_UNAVAILABLE"});
  const cookies=parseCookies(req.headers.cookie||"");
  const sql=neon(process.env.DATABASE_URL);
  try {
    const user=await resolveSession(sql,req);
    if(!user)return send(res,401,{ok:false,error:"AUTHENTICATION_REQUIRED"});
    const url=new URL(req.url,"https://qualexa.invalid");
    const parts=url.pathname.replace(/\/+$/,"").split("/").filter(Boolean);
    const resource=parts[3]||"";
    const companyId=url.searchParams.get("companyId");
    const scope=await resolveScope(sql,user,companyId);
    const db=createScopedSql(sql,user,scope);
    if(!["GET","HEAD","OPTIONS"].includes(method)&&!verifyCsrf(req,cookies))return send(res,403,{ok:false,error:"CSRF_VALIDATION_FAILED"});

    if(resource==="roles"&&parts.length===4&&method==="GET"){
      if(!scope.global&&!user.roles.includes("structure_moderator"))return send(res,403,{ok:false,error:"MASTER_DATA_ROLE_ADMIN_REQUIRED"});
      const rows=await db`SELECT role_code,category,can_create,can_update,updated_at FROM public.core_role_master_data_permissions WHERE company_id=${scope.companyId} ORDER BY role_code,category`;
      return send(res,200,{data:rows});
    }
    if(resource==="roles"&&parts.length===6&&parts[5]==="permissions"&&method==="PUT"){
      if(!scope.global&&!user.roles.includes("structure_moderator"))return send(res,403,{ok:false,error:"MASTER_DATA_ROLE_ADMIN_REQUIRED"});
      const roleCode=decodeURIComponent(parts[4]||""),body=bodyOf(req),category=String(body.category||"");
      if(!roleCode||!CATEGORIES.has(category))return send(res,400,{ok:false,error:"MASTER_DATA_ROLE_OR_CATEGORY_INVALID"});
      const role=await db`SELECT code FROM public.core_role_catalog WHERE code=${roleCode} AND assignable=TRUE LIMIT 1`;
      if(!role[0])return send(res,404,{ok:false,error:"MASTER_DATA_ROLE_NOT_FOUND"});
      const rows=await db`
        WITH permission AS (
          INSERT INTO public.core_role_master_data_permissions(company_id,role_code,category,can_create,can_update,updated_by,updated_at)
          VALUES(${scope.companyId},${roleCode},${category},${body.create===true},${body.update===true},${user.id},NOW())
          ON CONFLICT(company_id,role_code,category) DO UPDATE SET can_create=EXCLUDED.can_create,can_update=EXCLUDED.can_update,updated_by=EXCLUDED.updated_by,updated_at=NOW()
          RETURNING *
        ), audited AS (
          INSERT INTO public.core_master_data_audit_events(company_id,actor_id,action,category,record_id,reason,after_data)
          SELECT company_id,${user.id},'ROLE_PERMISSION_UPDATE',category,role_code,'Mise à jour des droits par rôle',to_jsonb(permission) FROM permission
          RETURNING id
        )
        SELECT permission.* FROM permission CROSS JOIN audited
      `;
      return send(res,200,{data:rows[0]});
    }
    if(resource==="users"&&parts.length===4&&method==="GET"){
      if(!scope.global&&!user.roles.includes("structure_moderator"))return send(res,403,{ok:false,error:"MASTER_DATA_USER_ADMIN_REQUIRED"});
      const users=await listCompanyUsers(db,scope);
      return send(res,200,{data:users});
    }
    if(resource==="sites"&&parts.length===4&&method==="GET")return send(res,200,{data:await listSites(db,scope)});
    if(resource==="sites"&&parts.length===4&&method==="POST")return send(res,201,{data:await createSite(db,user,scope,bodyOf(req))});
    if(resource==="sites"&&parts.length===5&&method==="PUT")return send(res,200,{data:await updateSite(db,user,scope,decodeURIComponent(parts[4]),bodyOf(req))});
    if(resource==="users"&&parts.length===6&&parts[5]==="sites"&&method==="PUT"){
      const targetId=decodeURIComponent(parts[4]);
      const result=await setUserSiteAccess(db,user,scope,targetId,bodyOf(req).site_ids);
      return send(res,200,{data:result});
    }
    if(resource==="users"&&parts.length===6&&parts[5]==="permissions"&&method==="PUT"){
      if(!scope.global&&!user.roles.includes("structure_moderator"))return send(res,403,{ok:false,error:"MASTER_DATA_USER_ADMIN_REQUIRED"});
      const targetId=decodeURIComponent(parts[4]);
      const targets=await db`SELECT id,role,company_id FROM public.users WHERE id=${targetId} AND company_id=${scope.companyId} LIMIT 1`;
      if(!targets[0])return send(res,404,{ok:false,error:"MASTER_DATA_USER_NOT_FOUND"});
      const targetRoles=await db`SELECT role_code FROM public.core_user_roles WHERE user_id=${targetId}`;
      const roles=[targets[0].role,...targetRoles.map(row=>row.role_code)];
      if(!scope.global&&roles.some(role=>["global_admin","structure_moderator"].includes(role)))return send(res,403,{ok:false,error:"MASTER_DATA_ADMIN_PERMISSION_PROTECTED"});
      const body=bodyOf(req),category=String(body.category||"");
      if(!CATEGORIES.has(category))return send(res,400,{ok:false,error:"MASTER_DATA_CATEGORY_INVALID"});
      const canCreate=body.create===true,canUpdate=body.update===true;
      const rows=await db`
        WITH permission AS (
          INSERT INTO public.core_master_data_permissions(user_id,company_id,category,can_create,can_update,updated_by,updated_at)
          VALUES (${targetId},${scope.companyId},${category},${canCreate},${canUpdate},${user.id},NOW())
          ON CONFLICT(user_id,category) DO UPDATE SET can_create=EXCLUDED.can_create,can_update=EXCLUDED.can_update,updated_by=EXCLUDED.updated_by,updated_at=NOW()
          RETURNING *
        ), audited AS (
          INSERT INTO public.core_master_data_audit_events(company_id,actor_id,action,category,record_id,reason,after_data)
          SELECT company_id,${user.id},'PERMISSION_UPDATE',category,user_id,'Attribution des habilitations CORE',to_jsonb(permission) FROM permission
          RETURNING id
        )
        SELECT permission.* FROM permission CROSS JOIN audited
      `;
      return send(res,200,{data:rows[0]});
    }

    const category=resource;
    if(!CATEGORIES.has(category))return send(res,404,{ok:false,error:"MASTER_DATA_ROUTE_NOT_FOUND"});
    if(method==="GET"&&parts.length===4)return send(res,200,{data:await listRecords(db,category,scope)});
    if(method==="POST"&&parts.length===4){
      if(!await canWrite(db,user,scope,category,"create"))return send(res,403,{ok:false,error:"MASTER_DATA_CREATE_FORBIDDEN"});
      return send(res,201,{data:await createRecord(db,user,scope,category,bodyOf(req))});
    }
    if(method==="PUT"&&parts.length===5){
      const id=decodeURIComponent(parts[4]||"");
      if(!id)return send(res,400,{ok:false,error:"MASTER_DATA_RECORD_ID_REQUIRED"});
      if(!await canWrite(db,user,scope,category,"update"))return send(res,403,{ok:false,error:"MASTER_DATA_UPDATE_FORBIDDEN"});
      return send(res,200,{data:await updateRecord(db,user,scope,category,id,bodyOf(req))});
    }
    res.setHeader("allow","GET, POST, PUT");
    return send(res,405,{ok:false,error:"METHOD_NOT_ALLOWED"});
  } catch(error) {
    const status=statusOf(error);
    return send(res,status,{ok:false,error:status>=500?"CORE_MASTER_DATA_SERVICE_UNAVAILABLE":String(error.message||"REQUEST_INVALID")});
  }
}
