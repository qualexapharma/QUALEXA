/**
 * QUALEXA CORE — PostgreSQL repository d'administration globale.
 * V1.1.0 — serveur uniquement ; aucune donnée d'administration côté navigateur.
 *
 * Dépendances obligatoires :
 * - pool node-postgres ;
 * - getAuthenticatedActor() : session vérifiée par l'authentification CORE ;
 * - invitationDispatcher.enqueue(client, invitation) : écrit dans une outbox fiable
 *   et retourne une référence de livraison, sans exposer de secret au navigateur.
 *
 * L'IdP doit lier auth_subject_id lors de l'acceptation de l'invitation.
 */
const MODULES = new Set(["elogbook","devi","capa","riski","clean","qa-academy","network"]);
const ACCOUNT_ROLES = new Set(["collaborator","structure_verifier","structure_moderator","quality_assurance","devi_investigator","devi_lead_investigator"]);
const PAGE = p => (p.page - 1) * p.pageSize;

function assertDependencies({pool,getAuthenticatedActor,invitationDispatcher}) {
  if(!pool||typeof pool.query!=="function"||typeof pool.connect!=="function") throw new TypeError("CORE_ADMIN_PG_POOL_REQUIRED");
  if(typeof getAuthenticatedActor!=="function") throw new TypeError("CORE_AUTH_SESSION_RESOLVER_REQUIRED");
  if(typeof invitationDispatcher?.enqueue!=="function") throw new TypeError("CORE_INVITATION_DISPATCHER_REQUIRED");
}
async function transaction(pool,fn) {
  const client=await pool.connect();
  try { await client.query("BEGIN"); const result=await fn(client); await client.query("COMMIT"); return result; }
  catch(error){try{await client.query("ROLLBACK");}catch{} throw error;}
  finally{client.release();}
}
const clean=v=>String(v??"").trim();
function accountStatus(s){if(!["active","suspended","disabled"].includes(s))throw new Error("CORE_ADMIN_ACCOUNT_STATUS_INVALID");return s;}
function requireGlobal(actor){
  const roles=Array.isArray(actor?.roles)?actor.roles:[actor?.role].filter(Boolean);
  if(!actor?.userId||!roles.includes("global_admin"))throw new Error("CORE_GLOBAL_ADMIN_REQUIRED");
  return String(actor.userId);
}
function audit(client,actorId,action,type,id,reason="",before=null,after=null){
  return client.query("INSERT INTO core_admin_audit_events(actor_id,action,entity_type,entity_id,reason,before_data,after_data) VALUES($1,$2,$3,$4,$5,$6::jsonb,$7::jsonb)",
    [actorId,action,type,String(id),clean(reason),before?JSON.stringify(before):null,after?JSON.stringify(after):null]);
}
function accountShape(row){return row?{id:row.id,firstName:row.first_name,lastName:row.last_name,username:row.username,email:row.email,companyId:row.company_id,companyName:row.company_name,structureId:row.structure_id,structureName:row.structure_name,status:row.status,roles:row.roles||[],moduleAccess:row.module_access||[],createdAt:row.created_at,updatedAt:row.updated_at}:null;}

export function createPostgresCoreAdminRepository({pool,getAuthenticatedActor,invitationDispatcher}={}) {
  assertDependencies({pool,getAuthenticatedActor,invitationDispatcher});
  async function authorize(actorId,client=null){
    const actor=await getAuthenticatedActor({client});
    const actual=requireGlobal(actor);
    if(actual!==String(actorId))throw new Error("CORE_SERVER_ACTOR_MISMATCH");
    return actor;
  }
  async function fetchAccount(client,id,lock=false){
    const {rows}=await client.query(`SELECT a.*,o.name company_name,s.name structure_name,
      COALESCE((SELECT json_agg(r.role_code ORDER BY r.role_code) FROM core_account_roles r WHERE r.account_id=a.id),'[]'::json) roles,
      COALESCE((SELECT json_agg(m.module_code ORDER BY m.module_code) FROM core_account_module_access m WHERE m.account_id=a.id),'[]'::json) module_access
      FROM core_accounts a JOIN core_admin_organizations o ON o.id=a.company_id
      JOIN core_admin_structures s ON s.id=a.structure_id WHERE a.id=$1 ${lock?"FOR UPDATE OF a":""}`,[id]);
    return accountShape(rows[0]);
  }
  async function validateCompanyStructure(client,companyId,structureId){
    const {rows}=await client.query("SELECT s.id FROM core_admin_structures s JOIN core_admin_organizations o ON o.id=s.company_id WHERE s.id=$1 AND s.company_id=$2 AND s.status='active' AND o.status='active'",[structureId,companyId]);
    if(!rows[0])throw new Error("CORE_ADMIN_STRUCTURE_COMPANY_MISMATCH");
  }
  function protectGlobalAdministrator(account){
    if(account?.roles?.includes("global_admin"))throw new Error("CORE_GLOBAL_ADMIN_ACCOUNT_PROTECTED");
  }
  async function replaceRoles(client,accountId,roles,actorId){
    if(!roles.length||roles.some(r=>!ACCOUNT_ROLES.has(r)))throw new Error("CORE_ADMIN_ROLE_INVALID");
    const {rows}=await client.query("SELECT code FROM core_role_catalog WHERE code=ANY($1::varchar[]) AND assignable=TRUE",[roles]);
    if(rows.length!==roles.length)throw new Error("CORE_ADMIN_ROLE_NOT_ASSIGNABLE");
    await client.query("DELETE FROM core_account_roles WHERE account_id=$1",[accountId]);
    for(const role of roles)await client.query("INSERT INTO core_account_roles(account_id,role_code,assigned_by) VALUES($1,$2,$3)",[accountId,role,actorId]);
  }
  async function replaceModules(client,accountId,modules,actorId){
    if(modules.some(m=>!MODULES.has(m)))throw new Error("CORE_ADMIN_MODULE_INVALID");
    await client.query("DELETE FROM core_account_module_access WHERE account_id=$1",[accountId]);
    for(const module of modules)await client.query("INSERT INTO core_account_module_access(account_id,module_code,granted_by) VALUES($1,$2,$3)",[accountId,module,actorId]);
  }
  return Object.freeze({
    async listAccounts({actorId,filters,pagination}){
      await authorize(actorId);
      const values=[],where=[];
      if(filters.query){values.push("%"+filters.query.replace(/[\\%_]/g,"\\$&")+"%");where.push("(a.first_name ILIKE $"+values.length+" ESCAPE '\\\\' OR a.last_name ILIKE $"+values.length+" ESCAPE '\\\\' OR a.username ILIKE $"+values.length+" ESCAPE '\\\\' OR a.email ILIKE $"+values.length+" ESCAPE '\\\\')");}
      if(filters.companyId){values.push(filters.companyId);where.push("a.company_id=$"+values.length);}
      if(filters.status&&filters.status!=="all"){values.push(filters.status);where.push("a.status=$"+values.length);}
      const clause=where.length?"WHERE "+where.join(" AND "):"";
      const count=await pool.query("SELECT COUNT(*)::int total FROM core_accounts a "+clause,values);
      values.push(pagination.pageSize,pagination.pageSize*(pagination.page-1));
      const {rows}=await pool.query(`SELECT a.*,o.name company_name,s.name structure_name,
        COALESCE((SELECT json_agg(r.role_code ORDER BY r.role_code) FROM core_account_roles r WHERE r.account_id=a.id),'[]'::json) roles,
        COALESCE((SELECT json_agg(m.module_code ORDER BY m.module_code) FROM core_account_module_access m WHERE m.account_id=a.id),'[]'::json) module_access
        FROM core_accounts a JOIN core_admin_organizations o ON o.id=a.company_id JOIN core_admin_structures s ON s.id=a.structure_id
        ${clause} ORDER BY a.created_at DESC LIMIT $${values.length-1} OFFSET $${values.length}`,values);
      return {items:rows.map(accountShape),total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createAccount({actorId,account}){
      return transaction(pool,async client=>{
        await authorize(actorId,client); await validateCompanyStructure(client,account.companyId,account.structureId);
        const {rows}=await client.query(`INSERT INTO core_accounts(first_name,last_name,username,email,company_id,structure_id,status,created_by)
          VALUES($1,$2,$3,$4,$5,$6,'pending_activation',$7) RETURNING id`,
          [account.firstName,account.lastName,account.username,account.email,account.companyId,account.structureId,actorId]);
        const id=rows[0].id;
        await replaceRoles(client,id,account.roles,actorId);await replaceModules(client,id,account.moduleAccess,actorId);
        const invitation=await invitationDispatcher.enqueue(client,{accountId:id,email:account.email,firstName:account.firstName,createdBy:actorId});
        if(!invitation?.deliveryRef)throw new Error("CORE_INVITATION_ENQUEUE_FAILED");
        await client.query("INSERT INTO core_account_invitations(account_id,email,delivery_ref,expires_at,created_by) VALUES($1,$2,$3,NOW()+INTERVAL '48 hours',$4)",[id,account.email,invitation.deliveryRef,actorId]);
        await audit(client,actorId,"ACCOUNT_CREATED","account",id,"Création du compte et invitation");
        return {id,status:"pending_activation",invitationQueued:true};
      });
    },
    async updateAccount({actorId,accountId,account}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);if(!before)throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");protectGlobalAdministrator(before);
        await validateCompanyStructure(client,account.companyId,account.structureId);
        await client.query("UPDATE core_accounts SET first_name=$2,last_name=$3,username=$4,email=$5,company_id=$6,structure_id=$7,updated_at=NOW() WHERE id=$1",
          [accountId,account.firstName,account.lastName,account.username,account.email,account.companyId,account.structureId]);
        await replaceRoles(client,accountId,account.roles,actorId);await replaceModules(client,accountId,account.moduleAccess,actorId);
        const after=await fetchAccount(client,accountId);await audit(client,actorId,"ACCOUNT_UPDATED","account",accountId,"Modification des informations et habilitations",before,after);
        return after;
      });
    },
    async setAccountStatus({actorId,accountId,status,reason}){
      accountStatus(status);
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);if(!before)throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");protectGlobalAdministrator(before);
        await client.query("UPDATE core_accounts SET status=$2,updated_at=NOW() WHERE id=$1",[accountId,status]);
        const after=await fetchAccount(client,accountId);await audit(client,actorId,"ACCOUNT_STATUS_CHANGED","account",accountId,reason,before,after);
        return after;
      });
    },
    async listOrganizations({actorId,pagination}){
      await authorize(actorId);
      const [count,data]=await Promise.all([pool.query("SELECT COUNT(*)::int total FROM core_admin_organizations"),pool.query("SELECT * FROM core_admin_organizations ORDER BY name LIMIT $1 OFFSET $2",[pagination.pageSize,PAGE(pagination)])]);
      return {items:data.rows,total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createOrganization({actorId,organization}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const {rows}=await client.query("INSERT INTO core_admin_organizations(name,legal_name,country) VALUES($1,$2,$3) RETURNING *",[organization.name,organization.legalName,organization.country]);
        await audit(client,actorId,"ORGANIZATION_CREATED","organization",rows[0].id,"Création de l'organisation",null,rows[0]);return rows[0];
      });
    },
    async updateOrganization({actorId,organizationId,organization}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const old=await client.query("SELECT * FROM core_admin_organizations WHERE id=$1 FOR UPDATE",[organizationId]);if(!old.rows[0])throw new Error("CORE_ADMIN_ORGANIZATION_NOT_FOUND");
        const {rows}=await client.query("UPDATE core_admin_organizations SET name=$2,legal_name=$3,country=$4,updated_at=NOW() WHERE id=$1 RETURNING *",[organizationId,organization.name,organization.legalName,organization.country]);
        await audit(client,actorId,"ORGANIZATION_UPDATED","organization",organizationId,"Modification organisation",old.rows[0],rows[0]);return rows[0];
      });
    },
    async listStructures({actorId,companyId,pagination}){
      await authorize(actorId);
      const [count,data]=await Promise.all([pool.query("SELECT COUNT(*)::int total FROM core_admin_structures WHERE company_id=$1",[companyId]),pool.query("SELECT * FROM core_admin_structures WHERE company_id=$1 ORDER BY name LIMIT $2 OFFSET $3",[companyId,pagination.pageSize,PAGE(pagination)])]);
      return {items:data.rows,total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    },
    async createStructure({actorId,structure}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const org=await client.query("SELECT id FROM core_admin_organizations WHERE id=$1 AND status='active'",[structure.companyId]);if(!org.rows[0])throw new Error("CORE_ADMIN_ORGANIZATION_NOT_ACTIVE");
        const {rows}=await client.query("INSERT INTO core_admin_structures(company_id,name) VALUES($1,$2) RETURNING *",[structure.companyId,structure.name]);
        await audit(client,actorId,"STRUCTURE_CREATED","structure",rows[0].id,"Création structure",null,rows[0]);return rows[0];
      });
    },
    async setStructureStatus({actorId,structureId,active,reason}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const old=await client.query("SELECT * FROM core_admin_structures WHERE id=$1 FOR UPDATE",[structureId]);if(!old.rows[0])throw new Error("CORE_ADMIN_STRUCTURE_NOT_FOUND");
        const status=active?"active":"disabled";
        if(!active){const users=await client.query("SELECT COUNT(*)::int count FROM core_accounts WHERE structure_id=$1 AND status IN ('active','pending_activation')",[structureId]);if(users.rows[0].count)throw new Error("CORE_STRUCTURE_HAS_ACTIVE_ACCOUNTS");}
        const {rows}=await client.query("UPDATE core_admin_structures SET status=$2,updated_at=NOW() WHERE id=$1 RETURNING *",[structureId,status]);
        await audit(client,actorId,"STRUCTURE_STATUS_CHANGED","structure",structureId,reason,old.rows[0],rows[0]);return rows[0];
      });
    },
    async listRoles({actorId}){
      await authorize(actorId);
      const {rows}=await pool.query("SELECT code,label,assignable FROM core_role_catalog WHERE assignable=TRUE ORDER BY label");
      return {items:rows};
    },
    async assignModuleAccess({actorId,accountId,modules,reason}){
      return transaction(pool,async client=>{
        await authorize(actorId,client);
        const before=await fetchAccount(client,accountId,true);if(!before)throw new Error("CORE_ADMIN_ACCOUNT_NOT_FOUND");protectGlobalAdministrator(before);
        await replaceModules(client,accountId,modules,actorId);
        const after=await fetchAccount(client,accountId);await audit(client,actorId,"MODULE_ACCESS_CHANGED","account",accountId,reason,before,after);
        return after;
      });
    },
    async getAccountAudit({actorId,accountId,pagination}){
      await authorize(actorId);
      const {rows}=await pool.query("SELECT id,actor_id,action,entity_type,entity_id,reason,before_data,after_data,created_at FROM core_admin_audit_events WHERE entity_id=$1 ORDER BY created_at DESC LIMIT $2 OFFSET $3",[accountId,pagination.pageSize,PAGE(pagination)]);
      const count=await pool.query("SELECT COUNT(*)::int total FROM core_admin_audit_events WHERE entity_id=$1",[accountId]);
      return {items:rows,total:count.rows[0].total,page:pagination.page,pageSize:pagination.pageSize};
    }
  });
}
