import { normalizeAnalysisInput } from "../../solutions/riski/riski-analysis.js";
import { createSimpleRisk } from "../../solutions/riski/amdec-simple.js";
import { createDevelopedRisk } from "../../solutions/riski/amdec-developed.js";
import { transitionAnalysisStatus } from "../../solutions/riski/riski-workflow.js";
import { normalizeAuditEvent, summarizeAuditChanges, normalizeHistoryPage } from "../../solutions/riski/riski-history.js";
import { buildReviewChecklist, validateReviewCompletion } from "../../solutions/riski/riski-governance.js";
// Construit une réponse HTTP JSON sans cache avec le statut et les en-têtes adaptés.
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"content-type":"application/json; charset=utf-8","cache-control":"no-store"}});
// Convertit les erreurs métier Q-RISKI en codes HTTP explicites.
function statusFor(error){
 const code=String(error?.message||"");
 if(error?.code==="23505")return 409;
 if(error?.code==="23503"||error?.code==="23514")return 400;
 if(error?.code==="42P01"||error?.code==="3F000")return 503;
 if(code.includes("AUTHENTICATED")||code.includes("SESSION"))return 401;
 if(code.includes("FORBIDDEN")||code.includes("ACCESS_DENIED"))return 403;
 if(code.includes("NOT_FOUND"))return 404;
 if(code.includes("REQUIRED")||code.includes("INVALID")||code.includes("MUST_BE")||code.includes("MISMATCH")||code.includes("TRANSITION_NOT_ALLOWED")||code.includes("REQUIRES_AT_LEAST")||code.includes("NOT_REVIEWABLE")||error instanceof SyntaxError)return 400;
 if(code.includes("UNAVAILABLE")||code.includes("NOT_CONFIGURED"))return 503;
 return 500;
}
// Crée le handler HTTP qui contrôle session, accès au module, CSRF et opérations Q-RISKI.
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
   if(path==="/api/riski/analyses"&&method==="POST"){
    const body=await request.json(),input=normalizeAnalysisInput(body);
    return json({data:await repository.create({input})},201);
   }
   let match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/history$/);
   if(match&&method==="GET"){
    const page=normalizeHistoryPage({limit:url.searchParams.get("limit")||50,beforeId:url.searchParams.get("before")||null});
    const events=await repository.listHistory({analysisId:decodeURIComponent(match[1]),...page});
    const items=events.map(event=>({...normalizeAuditEvent(event),changes:summarizeAuditChanges(event)}));
    return json({data:{items,nextBeforeId:items.length===page.limit?items[items.length-1].id:null}});
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/status$/);
   if(match&&method==="PATCH"){
    const analysisId=decodeURIComponent(match[1]),analysis=await repository.get({analysisId}),body=await request.json();
    const canApprove=roles.includes("global_admin")||roles.includes("quality_assurance")||modules.some(x=>String(x)==="riski:approve");
    const canClose=roles.includes("global_admin")||modules.some(x=>String(x)==="riski:close");
    const transition=transitionAnalysisStatus(analysis.status,body.status,{comment:body.comment,riskCount:(analysis.risks||[]).length,canApprove,canClose});
    return json({data:await repository.transitionStatus({analysisId,nextStatus:transition.to,comment:transition.comment})});
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/reviews$/);
   if(match&&method==="GET")return json({data:await repository.listReviews({analysisId:decodeURIComponent(match[1])})});
   if(match&&method==="POST"){
    const analysisId=decodeURIComponent(match[1]),analysis=await repository.get({analysisId}),body=await request.json();
    const checklist=buildReviewChecklist(analysis);
    const review={reviewedAt:body.reviewedAt,conclusion:body.conclusion,confirmedItemIds:body.confirmedItemIds};
    const validation=validateReviewCompletion(analysis,review,new Date());
    if(!validation.valid)return json({error:"QRI_REVIEW_INVALID",details:validation.errors,missingItems:validation.missingItems},400);
    const confirmed=new Set(body.confirmedItemIds.map(String));
    const confirmedItemIds=checklist.map(item=>item.id).filter(id=>confirmed.has(id));
    return json({data:await repository.createReview({analysisId,...review,confirmedItemIds,checklistSnapshot:checklist})},201);
   }
      match=path.match(/^\/api\/riski\/analyses\/([^/]+)$/);
   if(match&&method==="GET")return json({data:await repository.get({analysisId:decodeURIComponent(match[1])})});
   if(match&&method==="PUT"){
    const input=normalizeAnalysisInput(await request.json());
    return json({data:await repository.update({analysisId:decodeURIComponent(match[1]),input})});
   }
   if(match&&method==="DELETE"){
    const body=await request.json();
    return json({data:await repository.archive({analysisId:decodeURIComponent(match[1]),reason:body.reason})});
   }
   match=path.match(/^\/api\/riski\/analyses\/([^/]+)\/risks$/);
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
   if(match&&method==="POST"){
    const body=await request.json();
    return json({data:await repository.assessResidual({analysisId:decodeURIComponent(match[1]),riskId:decodeURIComponent(match[2]),input:body})});
   }
   return json({error:"QRI_ROUTE_NOT_FOUND"},404);
  }catch(error){const status=statusFor(error);return json({error:status>=500?"QRI_SERVICE_UNAVAILABLE":String(error.message||"REQUEST_INVALID")},status);}
 };
}
