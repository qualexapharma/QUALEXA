/** QUALEXA DEVI — Suivi CAPA des actions issues des déviations clôturées. */
export const CAPA_STATUSES=Object.freeze(["À réaliser","En cours","Réalisée","En retard"]);
const done=a=>["Terminée — vérification requise","Vérifiée"].includes(a?.status);
const isClosed=d=>d?.deviationStatus!==undefined?d.deviationStatus==="Clôturée":d?.status==="Clôturée";
export function getCapaStatus(action,{today=new Date().toISOString().slice(0,10)}={}){
 if(done(action))return "Réalisée";
 if(action?.status==="En cours")return "En cours";
 if(action?.dueDate&&action.dueDate<today)return "En retard";
 return "À réaliser";
}
export function buildCapaRows(deviations,{today=new Date().toISOString().slice(0,10)}={}){
 return (deviations||[]).filter(isClosed).flatMap(d=>(d.actions||[]).map(a=>({deviationId:d.id,deviationNumber:d.number,deviationTitle:d.description,companyId:d.companyId,structureId:d.structureId,actionId:a.id,actionNumber:a.number,type:a.type,description:a.description,owner:a.owner,ownerId:a.ownerId||null,ownerEmail:a.ownerEmail||"",dueDate:a.dueDate,status:getCapaStatus(a,{today}),progress:done(a)?100:Math.max(0,Math.min(100,Number(a.progress)||0)),evidence:Array.isArray(a.evidence)?a.evidence:[],history:Array.isArray(a.history)?a.history:[],raw:a})));
}
export function recordCapaProgress(deviation,actionId,{status,progress,comment="",actor,at=new Date().toISOString()}={}){
 if(!["À réaliser","En cours","Réalisée"].includes(status))throw new Error("Statut CAPA invalide.");
 if(!String(actor||"").trim())throw new Error("Auteur de la mise à jour obligatoire.");
 const d=structuredClone(deviation),a=d.actions?.find(x=>x.id===actionId);
 if(!a)throw new Error("Action CAPA introuvable.");
 if(["Vérifiée","Rejetée","Annulée"].includes(a.status))throw new Error("Cette action est déjà clôturée ou rejetée.");
 if(status==="Réalisée"&&!String(comment||"").trim())throw new Error("Le compte rendu de réalisation est obligatoire.");
 a.status=status==="Réalisée"?"Terminée — vérification requise":status==="À réaliser"?"À faire":"En cours";
 a.progress=status==="Réalisée"?100:Math.max(0,Math.min(100,Number(progress)||0));
 if(status==="Réalisée")a.execution={completedAt:at,completedBy:actor,comment:String(comment).trim()};
 a.history??=[];a.history.push({at,actor,action:"CAPA_PROGRESS_UPDATED",details:status+" · "+a.progress+" %"+(comment?" · "+String(comment).trim():"")});
 d.history??=[];d.history.push({at,actor,action:"CAPA_PROGRESS_UPDATED",details:(a.number||a.id)+" · "+status});
 d.updatedAt=at;return d;
}
export function addCapaEvidence(deviation,actionId,{name,reference="",actor,at=new Date().toISOString()}={}){
 if(!String(name||"").trim()||!String(actor||"").trim())throw new Error("Nom de preuve et auteur obligatoires.");
 const d=structuredClone(deviation),a=d.actions?.find(x=>x.id===actionId);if(!a)throw new Error("Action CAPA introuvable.");
 a.evidence??=[];const item={id:globalThis.crypto?.randomUUID?.()||"capa-evidence-"+Date.now(),name:String(name).trim(),reference:String(reference).trim(),addedBy:actor,addedAt:at};a.evidence.push(item);
 a.history??=[];a.history.push({at,actor,action:"CAPA_EVIDENCE_ADDED",details:item.name+(item.reference?" · "+item.reference:"")});
 d.history??=[];d.history.push({at,actor,action:"CAPA_EVIDENCE_ADDED",details:(a.number||a.id)+" · "+item.name});d.updatedAt=at;return d;
}
export function markCapaTransferred(deviation,{actor,at=new Date().toISOString()}={}){
 if(!isClosed(deviation))throw new Error("Le transfert CAPA est réservé aux déviations clôturées.");
 const d=structuredClone(deviation);if(d.capaTransfer?.transferredAt)return d;
 d.capaTransfer={transferredAt:at,transferredBy:actor||"Utilisateur QUALEXA",actionIds:(d.actions||[]).map(a=>a.id)};
 d.history??=[];d.history.push({at,actor:actor||"Utilisateur QUALEXA",action:"CAPA_PLAN_TRANSFERRED",details:(d.actions||[]).length+" action(s) transférée(s) au suivi CAPA."});return d;
}
