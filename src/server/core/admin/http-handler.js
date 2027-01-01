/**
 * QUALEXA CORE — HTTP handler administration globale.
 * V1.1.0 — à monter dans le serveur applicatif authentifié.
 */
import { createCoreAdminServices } from "../../../core/admin/admin-service.js";
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
function statusFor(error){
 if(error?.code==="23505")return 409;
 if(error?.code==="23503")return 400;
 const code=String(error?.message||"");
 if(code.includes("AUTHENTICATED")||code.includes("SESSION"))return 401;
 if(code.includes("FORBIDDEN")||code.includes("GLOBAL_ADMIN")||code.includes("ACTOR_MISMATCH"))return 403;
 if(code.includes("NOT_FOUND"))return 404;
 if(code.includes("INVALID")||code.includes("REQUIRED")||code.includes("MISMATCH")||code.includes("NOT_ACTIVE")||code.includes("HAS_ACTIVE")||code.includes("NOT_ASSIGNABLE")||error instanceof SyntaxError)return 400;
 if(code.includes("UNAVAILABLE")||code.includes("INCOMPLETE")||code.includes("PROVISIONING_NOT_CONFIGURED"))return 503;
 return 500;
}
const page=url=>({page:Number(url.searchParams.get("page")||1),pageSize:Number(url.searchParams.get("pageSize")||25)});
export function createCoreAdminHttpHandler({repository,getContext,verifyCsrf}={}){
 if(!repository||typeof getContext!=="function"||typeof verifyCsrf!=="function")throw new TypeError("CORE_ADMIN_HTTP_DEPENDENCIES_REQUIRED");
 return async request=>{
  try{
   const context=await getContext();
   if(!context?.user?.id)return json({error:"AUTHENTICATION_REQUIRED"},401);
   const roles=Array.isArray(context.user.roles)?context.user.roles:[context.user.role].filter(Boolean);
   const method=request.method.toUpperCase(),url=new URL(request.url),path=url.pathname.replace(/\/+$/,"");
   if(path==="/api/core/company/users"&&method==="GET"){
    if(!roles.includes("global_admin")&&!roles.includes("company_admin"))return json({error:"CORE_COMPANY_ADMIN_REQUIRED"},403);
    const companyId=String(context.company?.id||context.user.companyId||context.user.company_id||"");
    if(!companyId)return json({error:"CORE_COMPANY_CONTEXT_REQUIRED"},403);
    if(typeof repository.listCompanyAccounts!=="function")return json({error:"CORE_COMPANY_USER_SERVICE_UNAVAILABLE"},503);
    return json({data:await repository.listCompanyAccounts({actorId:String(context.user.id),companyId,filters:{query:url.searchParams.get("q")||"",status:url.searchParams.get("status")||"all"},pagination:page(url)})});
   }
   if(!roles.includes("global_admin"))return json({error:"CORE_GLOBAL_ADMIN_REQUIRED"},403);
   if(!["GET","HEAD","OPTIONS"].includes(method)&&!(await verifyCsrf(request,context)))return json({error:"CSRF_VALIDATION_FAILED"},403);
   const api=createCoreAdminServices({repository,getContext:()=>context});
   if(path==="/api/core/admin/accounts"&&method==="GET")return json({data:await api.accounts.list({query:url.searchParams.get("q")||"",companyId:url.searchParams.get("companyId")||"",status:url.searchParams.get("status")||"all"},page(url))});
   if(path==="/api/core/admin/accounts"&&method==="POST")return json({data:await api.accounts.create(await request.json())},201);
   let match=path.match(/^\/api\/core\/admin\/accounts\/([^/]+)$/);
   if(match&&method==="PUT")return json({data:await api.accounts.update(decodeURIComponent(match[1]),await request.json())});
   match=path.match(/^\/api\/core\/admin\/accounts\/([^/]+)\/status$/);
   if(match&&method==="PATCH"){const b=await request.json();return json({data:await api.accounts.setStatus(decodeURIComponent(match[1]),b.status,b.reason)});}
   match=path.match(/^\/api\/core\/admin\/accounts\/([^/]+)\/modules$/);
   if(match&&method==="PUT"){const b=await request.json();return json({data:await api.access.assignModules(decodeURIComponent(match[1]),b.modules,b.reason)});}
   match=path.match(/^\/api\/core\/admin\/accounts\/([^/]+)\/audit$/);
   if(match&&method==="GET")return json({data:await api.accounts.audit(decodeURIComponent(match[1]),page(url))});
   if(path==="/api/core/admin/organizations"&&method==="GET")return json({data:await api.organizations.list(page(url))});
   if(path==="/api/core/admin/organizations"&&method==="POST")return json({data:await api.organizations.create(await request.json())},201);
   match=path.match(/^\/api\/core\/admin\/organizations\/([^/]+)$/);
   if(match&&method==="PUT")return json({data:await api.organizations.update(decodeURIComponent(match[1]),await request.json())});
   if(path==="/api/core/admin/structures"&&method==="GET"){const companyId=url.searchParams.get("companyId")||"";return json({data:await api.structures.list(companyId,page(url))});}
   if(path==="/api/core/admin/structures"&&method==="POST")return json({data:await api.structures.create(await request.json())},201);
   match=path.match(/^\/api\/core\/admin\/structures\/([^/]+)\/status$/);
   if(match&&method==="PATCH"){const b=await request.json();return json({data:await api.structures.setStatus(decodeURIComponent(match[1]),b.active,b.reason)});}
   if(path==="/api/core/admin/roles"&&method==="GET")return json({data:await api.roles.list()});
   return json({error:"ROUTE_NOT_FOUND"},404);
  }catch(error){const status=statusFor(error);return json({error:status>=500?"CORE_ADMIN_SERVICE_UNAVAILABLE":String(error.message||"REQUEST_INVALID")},status);}
 };
}
