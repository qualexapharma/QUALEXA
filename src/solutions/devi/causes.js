export const CAUSE_STATUSES=Object.freeze(["Potentielle","En cours d’investigation","Confirmée","Rejetée"]);
export const CAUSE_TYPES=Object.freeze(["Cause racine","Cause contributive","Facteur aggravant","Cause non retenue"]);
const txt=v=>String(v??"").trim();
export function addCause(dossier,{description,type="Cause contributive",status="Potentielle",investigationId=null,actor,at=new Date().toISOString()}={}){
 if(!dossier||!txt(description)||!txt(actor))throw new Error("Dossier, description de cause et auteur obligatoires.");
 if(!CAUSE_TYPES.includes(type)||!CAUSE_STATUSES.includes(status))throw new Error("Type ou statut invalide.");
 if(status==="Confirmée")throw new Error("Une cause ne peut pas être confirmée à sa création.");
 const updated=structuredClone(dossier);updated.causes??=[];
 updated.causes.push({id:globalThis.crypto?.randomUUID?.()||("cause-"+Date.now()),description:txt(description),type,status,investigationId,evidenceIds:[],createdBy:txt(actor),createdAt:at,updatedAt:at,justification:"",confirmedBy:null,confirmedAt:null});
 updated.updatedAt=at;updated.history??=[];updated.history.push({at,action:"CAUSE_CREATED",actor:txt(actor),details:txt(description)});return updated;
}
export function linkCauseEvidence(dossier,causeId,evidence,{actor,at=new Date().toISOString()}={}){
 if(!txt(actor)||!txt(evidence?.reference)||!txt(evidence?.description))throw new Error("Auteur, référence et description de preuve obligatoires.");
 const updated=structuredClone(dossier),cause=updated.causes?.find(c=>c.id===causeId);if(!cause)throw new Error("Cause introuvable.");
 const item={id:evidence.id||("evidence-"+Date.now()),reference:txt(evidence.reference),description:txt(evidence.description),source:evidence.source||"Document / observation",addedBy:txt(actor),addedAt:at};
 cause.evidenceIds.push(item.id);updated.evidence??=[];updated.evidence.push(item);updated.updatedAt=at;updated.history??=[];updated.history.push({at,action:"CAUSE_EVIDENCE_LINKED",actor:txt(actor),details:causeId+" ← "+item.reference});return updated;
}
export function updateCauseStatus(dossier,causeId,{status,justification,actor,at=new Date().toISOString()}={}){
 if(!CAUSE_STATUSES.includes(status)||!txt(actor))throw new Error("Statut ou auteur invalide.");
 const updated=structuredClone(dossier),cause=updated.causes?.find(c=>c.id===causeId);if(!cause)throw new Error("Cause introuvable.");
 if(status==="Confirmée"&&(!txt(justification)||!cause.evidenceIds?.length))throw new Error("Une preuve liée et une justification sont obligatoires avant confirmation.");
 if(status==="Rejetée"&&!txt(justification))throw new Error("La justification du rejet est obligatoire.");
 cause.status=status;cause.justification=txt(justification);cause.updatedAt=at;cause.confirmedBy=status==="Confirmée"?txt(actor):null;cause.confirmedAt=status==="Confirmée"?at:null;
 updated.updatedAt=at;updated.history??=[];updated.history.push({at,action:"CAUSE_STATUS_CHANGED",actor:txt(actor),details:causeId+" — "+status});return updated;
}
export function validateRcaConclusion(dossier,{conclusion,actor,at=new Date().toISOString()}={}){
 if(!txt(conclusion)||!txt(actor))throw new Error("Conclusion RCA et auteur obligatoires.");
 const confirmed=(dossier.causes||[]).filter(c=>c.status==="Confirmée");
 if(!confirmed.length)throw new Error("Au moins une cause confirmée est nécessaire.");
 if(confirmed.some(c=>!c.evidenceIds?.length||!txt(c.justification)))throw new Error("Chaque cause confirmée doit conserver preuves et justification.");
 const updated=structuredClone(dossier);updated.rcaConclusion={conclusion:txt(conclusion),confirmedCauseIds:confirmed.map(c=>c.id),author:txt(actor),at};updated.updatedAt=at;updated.history??=[];updated.history.push({at,action:"RCA_CONCLUDED",actor:txt(actor),details:txt(conclusion)});return updated;
}