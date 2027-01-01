/**
 * QUALEXA CORE — PostgreSQL repository d'administration globale.
 * Adapté au référentiel historique canonique : users / companies / structures.
 * Serveur uniquement. Aucun compte, organisation ou structure parallèle.
 */
const MODULES = new Set(["elogbook","devi","capa","riski","clean","qa-academy","network"]);
const ACCOUNT_ROLES = new Set(["collaborator","structure_verifier","structure_moderator","quality_assurance","devi_investigator","devi_lead_investigator"]);
const PAGE = p => (p.page - 1) * p.pageSize;
const clean = v => String(v ?? "").trim();
const id = () => globalThis.crypto.randomUUID();

function assertDependencies({pool,getAuthenticatedActor}) {
  if(!pool || typeof pool.query!=="function" || typeof pool.connect!=="function") throw new TypeError("CORE_ADMIN_PG_POOL_REQUIRED");
  if(typeof getAuthenticatedActor!=="function") throw new TypeError("CORE_AUTH_SESSION_RESOLVER_REQUIRED");
}
async function transaction(pool,fn) {
  const client=await pool.connect();
  try { await client.query("BEGIN"); const value=await fn(client); await client.query("COMMIT"); return value; }
  catch(error) { try { await client.query("ROLLBACK"); } catch {} throw error; }
  finally { client.release(); }
}
function requireGlobal(actor) {
  const roles=Array.isArray(actor?.roles)?actor.roles:[actor?.role].filter(Boolean);
  if(!actor?.userId || !roles.includes("global_admin")) throw new Error("CORE_GLOBAL_ADMIN_REQUIRED");
  return String(actor.userId);
}
function accountShape(row) {
  if(!row) return null;
  return {
    id:row.id, firstName:row.full_name?.trim().split(/\s+/).slice(0,-1).join(" ") || row.full_name || "",
    lastName:row.full_name?.trim().split(/\s+/).slice(-1).join(" ") || "",
    fullName:row.full_name, username:row.username, email:row.email,
    companyId:row.company_id, companyName:row.company_name,
    structureId:row.structure_id, structureName:row.structure_name,
    status:row.active?"active":"disabled", roles:Array.isArray(row.roles)&&row.roles.length?row.roles:[row.role].filter(Boolean),
    moduleAccess:row.module_access||[], createdAt:row.created_at, updatedAt:row.updated_at
  };
}
async function audit(client,actorId,action,type,entityId,reason="",before=null,after=null) {
  await client.query(
    "INSERT INTO core_admin_audit_events(actor_id,action,entity_type,entity_id,reason,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)",
    [actorId,action,type,String(entityId),clean(reason),before?JSON.stringify(before):null,after?JSON.stringify(after):null]
  );
}
function companyIdentifier(name) {
  const base=clean(name).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toUpperCase().replace(/[^A-Z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,32) || "ORG";
  return base+"-"+globalThis.crypto.randomUUID().slice(0,8).toUpperCase();
}
function accountSelect(where="") {
  return `SELECT u.id,u.username,u.full_name,u.email,u.role,u.company_id,u.structure_id,u.active,u.created_at,u.updated_at,
    c.name AS company_name,s.name AS structure_name,
    COALESCE((SELECT json_agg(r.role_code ORDER BY r.role_code) FROM core_user_roles r WHERE r.user_id=u.id),'[]'::json) AS roles,
    COALESCE((SELECT json_agg(m.module_code ORDER BY m.module_code) FROM core_account_module_access m WHERE m.user_id=u.id),'[]'::json) AS module_access
    FROM users u LEFT JOIN companies c ON c.id=u.company_id LEFT JOIN structures s ON s.id=u.structure_id ${where}`;
}

export function createPostgresCoreAdminRepository({pool,getAuthenticatedActor}={}) {
  assertDependencies({pool,getAuthenticatedActor});
  async function authorize(actorId,client=null) {
    const actor=await getAuthenticatedActor({client});
    const actual=requireGlobal(actor);
    if(actual!==String(actorId)) throw new Error("CORE_SERVER_ACTOR_MISMATCH");
    return actor;
  }
  async function fetchAccount(client,userId,lock=false) {
    const result=await client.query(accountSelect("WHERE u.id=$1"+(lock?" FOR UPDATE OF u":"")),[userId]);
    return accountShape(result.rows[0]);
  }
  async function ensureCompanyStructure(client,companyId,structureId) {
    const result=await client.query(
      "SELECT s.id FROM structures s JOIN companies c ON c.id=s.company_id WHERE s.id=$1 AND s.company_id=$2 AND s.active=TRUE AND c.active=TRUE",
      [structureId,companyId]
    );
    if(!result.rows[0]) throw new Error("CORE_ADMIN_STRUCTURE_COMPANY_MISMATCH");
  }
  function protectGlobal(account) {
    if(account?.roles?.includes("global_admin") || account?.role==="global_admin") throw new Error("CORE_GLOBAL_ADMIN_ACCOUNT_PROTECTED");
  }
  async function replaceRoles(client,userId,roles,actorId) {
    if(!Array.isArray(roles)||!roles.length||roles.some(role=>!ACCOUNT_ROLES.has(role))) throw new Error("CORE_ADMIN_ROLE_INVALID");
    const found=await client.query("SELECT code FROM core_role_catalog WHERE code=ANY($1::varchar[]) AND assignable=TRUE",[roles]);
    if(found.rows.length!==roles.length) throw new Error("CORE_ADMIN_ROLE_NOT_ASSIGNABLE");
    await client.query("DELETE FROM core_user_roles WHERE user_id=$1",[userId]);
    for(const role of roles) await client.query(
      "INSERT INTO core_user_roles(user_id,role_code,assigned_by) VALUES($1,$2,$3)",[userId,role,actorId]
    );
    // Maintient le rôle historique lu par les écrans et l'authentification existants.
    await client.query("UPDATE users SET role=$2,updated_at=NOW() WHERE id=$1",[userId,roles[0]]);
  }
  async function replaceModules(client,userId,modules,actorId) {
    if(!Array.isArray(modules)||modules.some(module=>!MODULES.has(module))) throw new Error("CORE_ADMIN_MODULE_INVALID");
    await client.query("DELETE FROM core_account_module_access WHERE user_id=$1",[userId]);
    for(const module of modules) await client.query(
      "INSERT INTO core_account_module_access(user_id,module_code,granted_by) VALUES($1,$2,$3)",[userId,module,actorId]
    );
  }
  return Object.freeze({
    async listAccounts({actorId,filters={},pagination}) {
      await authorize(actorId);
      const values=[],where=[];
      if(filters.query) { values.push("%"+filters.query+"%"); const n=values.length; where.push("(u.full_name ILIKE $"+n+" OR u.username ILIKE $"+n+" OR COALESCE(u.email,'') ILIKE $"+n+")"); }
      if(filters.companyId) { values.push(filters.companyId); where.push("u.company_id=$"+values.length); }
      if(filters.status&&filters.status!=="all") { values.push(filters.status==="active"); where.push("u.active=$"+values.length); }
      const clause=where.length?" WHERE "+where.join(" AND "):"";
      const count=await pool.query("SELECT COUNT(*)::int total FROM users u"+clause,values);
      const dataValues=[...values,pagination.pageSize,PAGE(pagination)];
      const data=await pool.query(accountSelect(clause)+" ORDER BY u.created_at DESC LIMIT $"+(dataValues.length-1)+" OFFSET $"+dataValues.length,dataValues);
      return {items:data.rows.map(accountShape),total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async listCompanyAccounts({actorId,companyId,filters={},pagination}) {
      const actor=await getAuthenticatedActor({});
      const roles=Array.isArray(actor?.roles)?actor.roles:[actor?.role].filter(Boolean);
      if(String(actor?.userId||"")!==String(actorId)) throw new Error("CORE_SERVER_ACTOR_MISMATCH");
      const isGlobal=roles.includes("global_admin"),isCompanyAdmin=roles.includes("company_admin");
      if(!isGlobal&&!isCompanyAdmin) throw new Error("CORE_COMPANY_ADMIN_REQUIRED");
      const sessionCompany=String(actor?.companyId||actor?.company_id||"");
      const requestedCompany=String(companyId||"");
      if(!requestedCompany||(!isGlobal&&sessionCompany!==requestedCompany)) throw new Error("CORE_COMPANY_SCOPE_FORBIDDEN");
      const values=[requestedCompany],where=["u.company_id=$1"];
      if(filters.query){values.push("%"+clean(filters.query).slice(0,120)+"%");const n=values.length;where.push("(u.full_name ILIKE $"+n+" OR u.username ILIKE $"+n+" OR COALESCE(u.email,'') ILIKE $"+n+")");}
      if(filters.status==="active"||filters.status==="disabled"){values.push(filters.status==="active");where.push("u.active=$"+values.length);}
      const clause=" WHERE "+where.join(" AND ");
      const [count,data]=await Promise.all([
        pool.query("SELECT COUNT(*)::int total FROM users u"+clause,values),
        pool.query(accountSelect(clause)+" ORDER BY u.full_name ASC LIMIT $"+(values.length+1)+" OFFSET $"+(values.length+2),[...values,pagination.pageSize,PAGE(pagination)])
      ]);
      return {items:data.rows.map(accountShape),total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createAccount() {
      // users.password_hash est NOT NULL et aucun service d'identité/invitation vérifié
      // n'est actuellement raccordé. Ne jamais créer un compte fictif ou un hash factice.
      throw new Error("CORE_ADMIN_ACCOUNT_PROVISIONING_NOT_CONFIGURED");
    },
    async updateAccount({actorId,accountId,account}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);
        if(!before) throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");
        protectGlobal(before);
        await ensureCompanyStructure(client,account.companyId,account.structureId);
        const fullName=[clean(account.firstName),clean(account.lastName)].filter(Boolean).join(" ");
        await client.query(
          "UPDATE users SET full_name=$2,username=$3,email=$4,company_id=$5,structure_id=$6,updated_at=NOW() WHERE id=$1",
          [accountId,fullName,account.username,account.email,account.companyId,account.structureId]
        );
        await replaceRoles(client,accountId,account.roles,actorId);
        await replaceModules(client,accountId,account.moduleAccess,actorId);
        const after=await fetchAccount(client,accountId);
        await audit(client,actorId,"ACCOUNT_UPDATED","user",accountId,"Modification du compte et des habilitations",before,after);
        return after;
      });
    },
    async setAccountStatus({actorId,accountId,status,reason}) {
      if(!["active","suspended","disabled"].includes(status)) throw new Error("CORE_ADMIN_ACCOUNT_STATUS_INVALID");
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);
        if(!before) throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");
        protectGlobal(before);
        await client.query("UPDATE users SET active=$2,updated_at=NOW() WHERE id=$1",[accountId,status==="active"]);
        const after=await fetchAccount(client,accountId);
        await audit(client,actorId,"ACCOUNT_STATUS_CHANGED","user",accountId,reason,before,after);
        return after;
      });
    },
    async listOrganizations({actorId,pagination}) {
      await authorize(actorId);
      const [count,data]=await Promise.all([
        pool.query("SELECT COUNT(*)::int total FROM companies"),
        pool.query("SELECT id,name,company_identifier,active,created_at FROM companies ORDER BY name LIMIT $1 OFFSET $2",[pagination.pageSize,PAGE(pagination)])
      ]);
      return {items:data.rows.map(row=>({...row,status:row.active?"active":"disabled"})),total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createOrganization({actorId,organization}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const companyId=id();
        const {rows}=await client.query(
          "INSERT INTO companies(id,name,company_identifier,active) VALUES($1,$2,$3,TRUE) RETURNING id,name,company_identifier,active,created_at",
          [companyId,organization.name,companyIdentifier(organization.name)]
        );
        await audit(client,actorId,"ORGANIZATION_CREATED","company",companyId,"Création de l'entreprise",null,rows[0]);
        return {...rows[0],status:"active"};
      });
    },
    async updateOrganization({actorId,organizationId,organization}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const old=await client.query("SELECT id,name,company_identifier,active,created_at FROM companies WHERE id=$1 FOR UPDATE",[organizationId]);
        if(!old.rows[0]) throw new Error("CORE_ADMIN_ORGANIZATION_NOT_FOUND");
        const {rows}=await client.query("UPDATE companies SET name=$2 WHERE id=$1 RETURNING id,name,company_identifier,active,created_at",[organizationId,organization.name]);
        await audit(client,actorId,"ORGANIZATION_UPDATED","company",organizationId,"Modification de l'entreprise",old.rows[0],rows[0]);
        return {...rows[0],status:rows[0].active?"active":"disabled"};
      });
    },
    async listStructures({actorId,companyId,pagination}) {
      await authorize(actorId);
      const [count,data]=await Promise.all([
        pool.query("SELECT COUNT(*)::int total FROM structures WHERE company_id=$1",[companyId]),
        pool.query("SELECT id,company_id,name,active,created_at FROM structures WHERE company_id=$1 ORDER BY name LIMIT $2 OFFSET $3",[companyId,pagination.pageSize,PAGE(pagination)])
      ]);
      return {items:data.rows.map(row=>({...row,status:row.active?"active":"disabled"})),total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createStructure({actorId,structure}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const company=await client.query("SELECT id FROM companies WHERE id=$1 AND active=TRUE",[structure.companyId]);
        if(!company.rows[0]) throw new Error("CORE_ADMIN_ORGANIZATION_NOT_ACTIVE");
        const structureId=id();
        const {rows}=await client.query("INSERT INTO structures(id,company_id,name,active) VALUES($1,$2,$3,TRUE) RETURNING id,company_id,name,active,created_at",[structureId,structure.companyId,structure.name]);
        await audit(client,actorId,"STRUCTURE_CREATED","structure",structureId,"Création de la structure",null,rows[0]);
        return {...rows[0],status:"active"};
      });
    },
    async setStructureStatus({actorId,structureId,active,reason}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const old=await client.query("SELECT id,company_id,name,active,created_at FROM structures WHERE id=$1 FOR UPDATE",[structureId]);
        if(!old.rows[0]) throw new Error("CORE_ADMIN_STRUCTURE_NOT_FOUND");
        if(!active) {
          const used=await client.query("SELECT COUNT(*)::int count FROM users WHERE structure_id=$1 AND active=TRUE",[structureId]);
          if(used.rows[0].count) throw new Error("CORE_STRUCTURE_HAS_ACTIVE_ACCOUNTS");
        }
        const {rows}=await client.query("UPDATE structures SET active=$2 WHERE id=$1 RETURNING id,company_id,name,active,created_at",[structureId,Boolean(active)]);
        await audit(client,actorId,"STRUCTURE_STATUS_CHANGED","structure",structureId,reason,old.rows[0],rows[0]);
        return {...rows[0],status:rows[0].active?"active":"disabled"};
      });
    },
    async listRoles({actorId}) {
      await authorize(actorId);
      const {rows}=await pool.query("SELECT code,label,assignable FROM core_role_catalog WHERE assignable=TRUE ORDER BY label");
      return {items:rows};
    },
    async assignModuleAccess({actorId,accountId,modules,reason}) {
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);
        if(!before) throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");
        protectGlobal(before);
        await replaceModules(client,accountId,modules,actorId);
        const after=await fetchAccount(client,accountId);
        await audit(client,actorId,"MODULE_ACCESS_CHANGED","user",accountId,reason,before,after);
        return after;
      });
    },
    async getAccountAudit({actorId,accountId,pagination}) {
      await authorize(actorId);
      const values=[String(accountId),pagination.pageSize,PAGE(pagination)];
      const {rows}=await pool.query(
        "SELECT id,actor_id,action,entity_type,entity_id,reason,before_data,after_data,created_at FROM core_admin_audit_events WHERE entity_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",values
      );
      const count=await pool.query("SELECT COUNT(*)::int total FROM core_admin_audit_events WHERE entity_id=$1",[String(accountId)]);
      return {items:rows,total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    }
  });
}
