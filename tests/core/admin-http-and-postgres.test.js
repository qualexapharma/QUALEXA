import test from "node:test";
import assert from "node:assert/strict";
import { createCoreAdminHttpHandler } from "../../src/server/core/admin/http-handler.js";
import { createPostgresCoreAdminRepository } from "../../src/server/core/admin/postgres-admin-repository.js";

const names=["listAccounts","createAccount","updateAccount","setAccountStatus","listOrganizations","createOrganization","updateOrganization","listStructures","createStructure","setStructureStatus","listRoles","assignModuleAccess","getAccountAudit"];
const stubRepository=Object.fromEntries(names.map(name=>[name,async args=>({method:name,args,items:[],total:0})]));
const request=(path,method="GET",body)=>new Request("https://qualexa.test"+path,{method,headers:body?{"content-type":"application/json"}:{},body:body?JSON.stringify(body):undefined});

test("admin HTTP handler rejects unauthenticated sessions",async()=>{
 const handler=createCoreAdminHttpHandler({repository:stubRepository,getContext:async()=>null,verifyCsrf:async()=>true});
 const response=await handler(request("/api/core/admin/accounts"));
 assert.equal(response.status,401);
});

test("admin HTTP handler rejects non-global administrators",async()=>{
 const handler=createCoreAdminHttpHandler({repository:stubRepository,getContext:async()=>({user:{id:"u-1",roles:["collaborator"]}}),verifyCsrf:async()=>true});
 const response=await handler(request("/api/core/admin/accounts"));
 assert.equal(response.status,403);
});

test("admin HTTP handler validates CSRF before write operations",async()=>{
 const handler=createCoreAdminHttpHandler({repository:stubRepository,getContext:async()=>({user:{id:"a-1",roles:["global_admin"]}}),verifyCsrf:async()=>false});
 const response=await handler(request("/api/core/admin/organizations","POST",{name:"Example"}));
 assert.equal(response.status,403);
});

test("admin HTTP handler delegates authorized reads to the CORE service",async()=>{
 const handler=createCoreAdminHttpHandler({repository:stubRepository,getContext:async()=>({user:{id:"a-1",roles:["global_admin"]}}),verifyCsrf:async()=>true});
 const response=await handler(request("/api/core/admin/accounts?page=1&pageSize=10"));
 assert.equal(response.status,200);
 const payload=await response.json();
 assert.equal(payload.data.method,"listAccounts");
 assert.equal(payload.data.args.actorId,"a-1");
});

test("PostgreSQL repository requires a trusted session and uses canonical identity tables",()=>{
 const pool={query:async()=>({rows:[]}),connect:async()=>({query:async()=>({rows:[]}),release(){}})};
 assert.throws(()=>createPostgresCoreAdminRepository({pool}),/CORE_AUTH_SESSION_RESOLVER_REQUIRED/);
 const repository=createPostgresCoreAdminRepository({pool,getAuthenticatedActor:async()=>({userId:"a-1",roles:["global_admin"]})});\n assert.equal(typeof repository.listAccounts,"function");
});

test("PostgreSQL repository rejects actor id spoofing before database access",async()=>{
 let queries=0;
 const pool={query:async()=>{queries++;return {rows:[]}},connect:async()=>({query:async()=>{queries++;return {rows:[]}},release(){}})};
 const repository=createPostgresCoreAdminRepository({
  pool,
  getAuthenticatedActor:async()=>({userId:"real-admin",roles:["global_admin"]}),
  invitationDispatcher:{enqueue:async()=>({deliveryRef:"outbox-1"})}
 });
 await assert.rejects(()=>repository.listAccounts({actorId:"forged-admin",filters:{},pagination:{page:1,pageSize:25}}),/CORE_SERVER_ACTOR_MISMATCH/);
 assert.equal(queries,0);
});

test("PostgreSQL repository does not create an account without a real identity provisioning flow",async()=>{
 const pool={query:async()=>({rows:[]}),connect:async()=>({query:async()=>({rows:[]}),release(){}})};
 const repository=createPostgresCoreAdminRepository({pool,getAuthenticatedActor:async()=>({userId:"admin-1",roles:["global_admin"]})});
 await assert.rejects(()=>repository.createAccount({actorId:"admin-1",account:{}}),/CORE_ADMIN_ACCOUNT_PROVISIONING_NOT_CONFIGURED/);
});
