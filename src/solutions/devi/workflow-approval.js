/** QUALEXA DEVI 1.22 — Transitions séquentielles et approbations séparées. */
const clean=v=>String(v??"").trim();
export const WORKFLOW_STAGES=Object.freeze(["À compléter","Qualification AQ","Évaluation du risque","Évaluation d'impact","Confinement","Investigation","Conclusion de l'investigation","Plan d'actions","Vérification d'efficacité","Approbation finale","Clôturée"]);
export function requestStageTransition(dossier,nextStage,{actor,reason,at=new Date().toISOString()}={}){
 if(!dossier||["Clôturée","Annulée"].includes(dossier.status))throw new Error("Dossier clôturé ou annulé : transition impossible.");
 const i=WORKFLOW_STAGES.indexOf(dossier.stage),n=WORKFLOW_STAGES.indexOf(nextStage);if(i<0||n!==i+1||nextStage==="Clôturée")throw new Error("Transition non autorisée ou étape sautée.");
 if(!clean(actor)||!clean(reason))throw new Error("Acteur et justification obligatoires.");
 const d=structuredClone(dossier);d.pendingTransition={from:d.stage,to:nextStage,requestedBy:clean(actor),reason:clean(reason),requestedAt:at,status:"En attente d'approbation"};d.status="Transition en attente d'approbation";d.history??=[];d.history.push({at,action:"STAGE_TRANSITION_REQUESTED",actor:clean(actor),details:nextStage+" — "+clean(reason)});return d;
}
export function decideStageTransition(dossier,{decision,approver,comment,at=new Date().toISOString()}={}){
 if(!["Approuvée","Refusée"].includes(decision)||!clean(approver)||!clean(comment))throw new Error("Décision, approbateur et commentaire obligatoires.");
 const d=structuredClone(dossier),p=d.pendingTransition;if(!p||p.status!=="En attente d'approbation")throw new Error("Aucune transition en attente.");
 if(p.requestedBy===clean(approver))throw new Error("Séparation des tâches : auto-approbation interdite.");
 p.status=decision;p.decision={approver:clean(approver),comment:clean(comment),at};d.pendingTransition=null;
 if(decision==="Approuvée"){d.stage=p.to;d.status=p.to}else{d.stage=p.from;d.status="Transition refusée — action requise"}
 d.history??=[];d.history.push({at,action:"STAGE_TRANSITION_"+(decision==="Approuvée"?"APPROVED":"REJECTED"),actor:clean(approver),details:p.to+" — "+clean(comment)});d.updatedAt=at;return d;
}
export function approveFinalClosure(dossier,{approver,comment,at=new Date().toISOString()}={}){
 if(!clean(approver)||!clean(comment))throw new Error("Approbateur final et justification obligatoires.");
 if(dossier.stage!=="Approbation finale")throw new Error("Étape Approbation finale obligatoire.");
 if(dossier.pendingTransition)throw new Error("Une transition est en attente.");
 if((dossier.actions||[]).some(a=>!["Vérifiée","Annulée"].includes(a.status)))throw new Error("Des actions restent non vérifiées ou non annulées.");
 if((dossier.containment||[]).some(c=>!["Vérifiée","Rejetée"].includes(c.status)))throw new Error("Des confinements restent à vérifier.");
 if(dossier.riskAssessment&&!dossier.riskAssessment.validation)throw new Error("Évaluation du risque non approuvée.");
 if(dossier.impactAssessment&&!dossier.impactAssessment.approval)throw new Error("Évaluation d'impact non approuvée.");
 const d=structuredClone(dossier);d.stage="Clôturée";d.status="Clôturée";d.finalApproval={approver:clean(approver),comment:clean(comment),at};d.closedAt=at;d.history??=[];d.history.push({at,action:"DEVIATION_CLOSED",actor:clean(approver),details:clean(comment)});return d;
}