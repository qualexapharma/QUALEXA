const transitions=Object.freeze({draft:["in_review"],in_review:["approved","draft"],approved:["closed"],closed:[],archived:[]});
// Valide les transitions de statut, les commentaires obligatoires et les habilitations de revue.
export function transitionAnalysisStatus(currentStatus,nextStatus,{comment="",riskCount=0,canApprove=false,canClose=false}={}){
 if(!transitions[currentStatus]?.includes(nextStatus))throw new Error("QRI_WORKFLOW_TRANSITION_NOT_ALLOWED");
 if(nextStatus==="in_review"&&Number(riskCount)<1)throw new Error("QRI_WORKFLOW_REQUIRES_AT_LEAST_ONE_RISK");
 if(nextStatus==="approved"&&!canApprove)throw new Error("QRI_WORKFLOW_APPROVAL_FORBIDDEN");
 if(nextStatus==="draft"&&currentStatus==="in_review"&&!canApprove)throw new Error("QRI_WORKFLOW_RETURN_FORBIDDEN");
 if(nextStatus==="closed"&&!canClose)throw new Error("QRI_WORKFLOW_CLOSE_FORBIDDEN");
 if(["approved","draft","closed"].includes(nextStatus)&&!String(comment).trim())throw new Error("QRI_WORKFLOW_COMMENT_REQUIRED");
 return {from:currentStatus,to:nextStatus,comment:String(comment).trim()};
}
export const ANALYSIS_WORKFLOW_TRANSITIONS=transitions;
