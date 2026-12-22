import { normalizeAnalysisInput } from "../../solutions/riski/riski-analysis.js";
import { createSimpleRisk } from "../../solutions/riski/amdec-simple.js";
import { createDevelopedRisk } from "../../solutions/riski/amdec-developed.js";
import { transitionAnalysisStatus } from "../../solutions/riski/riski-workflow.js";
  // json: explique le rôle de cette fonction et les données qu'elle traite.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
  // statusFor: explique le rôle de cette fonction et les données qu'elle traite.
function statusFor(error){
 const code=String(error?.message||"");
 if(error?.code==="23505")return 409;
 if(error?.code==="23503"||error?.code==="23514")return 400;
 if(code.includes("AUTHENTICATED")||code.includes("SESSION"))return 401;
 if(code.includes("FORBIDDEN")||code.includes("ACCESS_DENIED"))return 403;
 if(code.includes("NOT_FOUND"))return 404;
 if(code.includes("REQUIRED")||code.includes("INVALID")||code.includes("MUST_BE")||code.includes("MISMATCH")||code.includes("TRANSITION_NOT_ALLOWED")||code.includes("REQUIRES_AT_LEAST")||error instanceof SyntaxError)return 400;
 if(code.includes("UNAVAILABLE")||code.includes("NOT_CONFIGURED"))return 503;
 return 500;
}
  // createRiskiHttpHandler: explique le rôle de cette fonction et les données qu'elle traite.
export function createRiskiHttpHandler({repository,getContext,verifyCsrf}={}){
 if(!repository||typeof getContext!=="function"||typeof verifyCsrf!=="function")throw new TypeError("QRI_HTTP_DEPENDENCIES_REQUIRED");
 return async request=>{
  try{
   const context=await getContext();
   if(!context?.user?.id)return json({error:"AUTHENTICATION_REQUIRED"},401);
   const user=context.user,roles=Array.isArray(user.roles)?user.roles:[user.role].filter(Boolean);
   const modules=[...(user.moduleAccess||[]),...(user.module_access||[]),...(user.module_permissions||[])];
   if(!roles.includes("global_admin")&&!modules.some(x=>["riski","riski:access"].includes(String(x))))return json({error:"QRI_ACCESS_DENIED"},403);
   const method=request.method.toUpperCase(),url=new URL(request.url),path=url.pathname.replace(/\/+$/,"");
   if(!["GET","HEAD","OPTIONS"].includes(method)&&!(await verifyCsrf(request,context)))return json({error:"CSRF_VALIDATION_FAILED"},403);
   if(path==="/api/riski/analyses"&&method==="GET")return json({data:await repository.list({filters:{status:url.searchParams.get("status")||"",method:url.searchParams.get("method")||"",query:url.searchParams.get("q")||""}})});
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(path==="/api/riski/analyses"&&method==="POST"){
    const body=await request.json(),input=normalizeAnalysisInput(body);
    return json({data:await repository.create({input})},201);
   }
   let match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/status$/);
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(match&&method==="PATCH"){
    const analysisId=decodeURIComponent(match[1]),analysis=await repository.get({analysisId}),body=await request.json();
  // canApprove: explique le rôle de cette fonction et les données qu'elle traite.
    const canApprove=roles.includes("global_admin")||roles.includes("quality_assurance")||modules.some(x=>String(x)==="riski:approve");
  // canClose: explique le rôle de cette fonction et les données qu'elle traite.
    const canClose=roles.includes("global_admin")||modules.some(x=>String(x)==="riski:close");
    const transition=transitionAnalysisStatus(analysis.status,body.status,{comment:body.comment,riskCount:(analysis.risks||[]).length,canApprove,canClose});
    return json({data:await repository.transitionStatus({analysisId,nextStatus:transition.to,comment:transition.comment})});
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)$/);
   if(match&&method==="GET")return json({data:await repository.get({analysisId:decodeURIComponent(match[1])})});
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(match&&method==="PUT"){
    const input=normalizeAnalysisInput(await request.json());
    return json({data:await repository.update({analysisId:decodeURIComponent(match[1]),input})});
   }
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(match&&method==="DELETE"){
    const body=await request.json();
    return json({data:await repository.archive({analysisId:decodeURIComponent(match[1]),reason:body.reason})});
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/risks$/);
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(match&&method==="POST"){
    const analysis=await repository.get({analysisId:decodeURIComponent(match[1])});
    const body=await request.json();
    const risk=analysis.method==="amdec_developpee"?createDevelopedRisk(body):createSimpleRisk(body);
    return json({data:await repository.addRisk({analysisId:decodeURIComponent(match[1]),input:risk})},201);
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/risks\/([^/]+)\/actions$/);
   if(match&&method==="POST")return json({data:await repository.addAction({analysisId:decodeURIComponent(match[1]),riskId:decodeURIComponent(match[2]),input:await request.json()})},201);
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/risks\/([^/]+)\/actions\/([^/]+)$/);
   if(match&&method==="PUT")return json({data:await repository.updateAction({analysisId:decodeURIComponent(match[1]),riskId:decodeURIComponent(match[2]),actionId:decodeURIComponent(match[3]),input:await request.json()})});
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/risks\/([^/]+)\/residual$/);
  // if: explique le rôle de cette fonction et les données qu'elle traite.
   if(match&&method==="POST"){
    const body=await request.json();
    return json({data:await repository.assessResidual({analysisId:decodeURIComponent(match[1]),riskId:decodeURIComponent(match[2]),input:body})});
   }
   return json({error:"QRI_ROUTE_NOT_FOUND"},404);
  }catch(error){const status=statusFor(error);return json({error:status>=500?"QRI_SERVICE_UNAVAILABLE":String(error.message||"REQUEST_INVALID")},status);}
 };
}
