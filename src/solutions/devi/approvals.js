/** QUALEXA DEVI — workflow d'approbation AQ par rubrique.
 * Prototype local : la signature et les habilitations doivent être raccordées à CORE
 * avant tout usage réglementé.
 */
export const DEVIATION_APPROVAL_SECTIONS = Object.freeze([
  {key:"risk",label:"Évaluation du risque"},
  {key:"containment",label:"Actions immédiates"},
  {key:"impact",label:"Évaluation d’impact"},
  {key:"investigation",label:"Investigation et causes"},
  {key:"effectiveness",label:"Vérification de l’efficacité"},
  {key:"actionPlan",label:"Plan d’action"}
]);
const clean=v=>String(v??"").trim();
export function submitSectionApproval(dossier,sectionKey,{actor,rationale,at=new Date().toISOString()}={}){
 const section=DEVIATION_APPROVAL_SECTIONS.find(x=>x.key===sectionKey);
 if(!section)throw new Error("Rubrique d’approbation inconnue.");
 if(!clean(actor)||!clean(rationale))throw new Error("Auteur et justification de soumission obligatoires.");
 if(sectionKey==="risk"&&!dossier.riskValidated)throw new Error("La validation AQ de l’évaluation G × O × D doit d’abord être enregistrée.");
 if(sectionKey==="impact"&&!(dossier.impactAssessment?.approval||dossier.impactValidated))throw new Error("L’approbation AQ de l’évaluation d’impact doit d’abord être enregistrée.");
 if(sectionKey==="investigation"){
  const completed=(dossier.investigations||[]).some(x=>clean(x.conclusion));
  if(!dossier.rcaConclusion&&!completed)throw new Error("Enregistre une conclusion RCA ou la conclusion d’au moins une investigation.");
  if(["Majeure","Critique"].includes(dossier.finalClassification||dossier.risk?.severity)&&!(dossier.investigations||[]).length)throw new Error("Une méthode d’investigation structurée est obligatoire pour cette classification.");
 }
 if(sectionKey==="containment"&&(dossier.containment||[]).some(x=>!["Vérifiée — efficace","Vérifiée — inefficace"].includes(x.status)))throw new Error("Toutes les actions immédiates doivent être vérifiées avant la soumission AQ.");
 if(sectionKey==="effectiveness"){
  const pending=(dossier.actions||[]).filter(x=>["Terminée — vérification requise"].includes(x.status)&&!x.effectiveness?.conclusion);
  if(pending.length&&!/non applicable|sans objet/i.test(clean(rationale)))throw new Error("Documente les vérifications d’efficacité ou justifie explicitement leur non-applicabilité.");
 }
 if(sectionKey==="actionPlan"&&!(dossier.actions||[]).length&&!/aucune action|non applicable|sans objet/i.test(clean(rationale)))throw new Error("Ajoute les actions ou justifie explicitement qu’aucune action n’est nécessaire.");
 const d=structuredClone(dossier);d.approvals??={};d.approvalHistory??={};
 const prior=d.approvals[sectionKey];
 if(prior?.status==="En attente AQ")throw new Error("Cette rubrique est déjà en attente d’approbation AQ.");
 const record={sectionKey,label:section.label,status:"En attente AQ",submittedBy:clean(actor),submittedAt:at,rationale:clean(rationale),decision:null};
 d.approvals[sectionKey]=record;(d.approvalHistory[sectionKey]??=[]).push(structuredClone(record));
 d.updatedAt=at;d.history??=[];d.history.push({at,action:"SECTION_SUBMITTED_FOR_AQ",actor:clean(actor),details:section.label});
 return d;
}
export function decideSectionApproval(dossier,sectionKey,{decision,approver,comment,at=new Date().toISOString()}={}){
 if(!["Approuvée","Rejetée","Complément requis"].includes(decision))throw new Error("Décision AQ invalide.");
 if(!clean(approver)||!clean(comment))throw new Error("Approbateur AQ et commentaire obligatoires.");
 const d=structuredClone(dossier),record=d.approvals?.[sectionKey];
 if(!record||record.status!=="En attente AQ")throw new Error("Aucune soumission en attente pour cette rubrique.");
 record.status=decision;record.decision={decision,by:clean(approver),at,comment:clean(comment)};
 const history=d.approvalHistory?.[sectionKey]||[];const latest=[...history].reverse().find(x=>x.submittedAt===record.submittedAt);
 if(latest){latest.status=decision;latest.decision=structuredClone(record.decision)}
 d.updatedAt=at;d.history??=[];d.history.push({at,action:"SECTION_AQ_"+decision.toUpperCase().replaceAll(" ","_"),actor:clean(approver),details:record.label+" — "+clean(comment)});
 return d;
}
export function isSectionApproved(dossier,sectionKey){
 if(sectionKey==="risk"&&dossier?.riskValidated)return true;
 if(sectionKey==="impact"&&(dossier?.impactValidated||dossier?.impactAssessment?.approval))return true;
 return dossier?.approvals?.[sectionKey]?.status==="Approuvée";
}
export function canCloseDeviation(dossier){
 const missing=DEVIATION_APPROVAL_SECTIONS.filter(s=>!isSectionApproved(dossier,s.key)).map(s=>s.label);
 return {allowed:missing.length===0,missing};
}
export function closeDeviation(dossier,{actor,comment,at=new Date().toISOString()}={}){
 const check=canCloseDeviation(dossier);
 if(!check.allowed)throw new Error("Clôture impossible. Approbations AQ manquantes : "+check.missing.join(", ")+".");
 if(!clean(actor)||!clean(comment))throw new Error("Responsable AQ et justification de clôture obligatoires.");
 if(dossier.status==="Clôturée")throw new Error("Cette déviation est déjà clôturée.");
 const d=structuredClone(dossier);d.status="Clôturée";d.stage="Clôturée";d.closedAt=at;d.closedBy=clean(actor);d.closure={closedAt:at,closedBy:clean(actor),comment:clean(comment)};
 d.updatedAt=at;d.history??=[];d.history.push({at,action:"DEVIATION_CLOSED",actor:clean(actor),details:clean(comment)});
 return d;
}

/** Invalidate an earlier AQ decision whenever the approved content is modified. */
export function invalidateSectionApproval(dossier,sectionKey,{actor="Utilisateur",reason="Contenu modifié",at=new Date().toISOString()}={}){
 const record=dossier?.approvals?.[sectionKey];
 if(!record||!["Approuvée","En attente AQ"].includes(record.status))return dossier;
 const d=structuredClone(dossier);d.approvals[sectionKey]={...record,status:"À resoumettre",decision:null,invalidatedAt:at,invalidatedBy:actor,invalidationReason:reason};
 d.updatedAt=at;d.history??=[];d.history.push({at,action:"SECTION_APPROVAL_INVALIDATED",actor,details:(record.label||sectionKey)+" — "+reason});
 return d;
}
