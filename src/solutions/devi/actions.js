/**
 * QUALEXA DEVI 1.20 — Gestion structurée du cycle de vie des actions.
 * L'exécution est enregistrée séparément de la vérification d'efficacité.
 * Les dates initiales sont conservées même lorsqu'une prolongation est approuvée.
 */
export const ACTION_TYPES=Object.freeze(["Correction","Corrective","Préventive","Confinement","Sécurisation"]);
export const ACTION_STATUSES=Object.freeze(["À faire","En cours","En attente","Terminée — vérification requise","Vérifiée","Rejetée","Annulée"]);
const clean=v=>String(v??"").trim();
export function createAction(dossier,input,{at=new Date().toISOString()}={}){
 const {type,description,owner,dueDate,observation="",priority="Normale",causeIds=[],actor}=input||{};
 if(!ACTION_TYPES.includes(type)||!clean(description)||!clean(owner)||!/^\d{4}-\d{2}-\d{2}$/.test(String(dueDate||""))||!clean(actor))throw new Error("Type, description, responsable, échéance et auteur obligatoires.");
 const valid=new Set((dossier.causes||[]).map(c=>c.id));if(!Array.isArray(causeIds)||causeIds.some(id=>!valid.has(id)))throw new Error("Cause associée inconnue.");
 const d=structuredClone(dossier);d.actions??=[];const action={id:globalThis.crypto?.randomUUID?.()||"act-"+Date.now(),number:"ACT-"+String(d.actions.length+1).padStart(4,"0"),type,description:clean(description),owner:clean(owner),dueDate,originalDueDate:dueDate,observation:clean(observation),priority,status:"À faire",causeIds:[...new Set(causeIds)],createdBy:clean(actor),createdAt:at,execution:null,extensions:[],history:[{at,actor:clean(actor),action:"CREATED"}]};d.actions.push(action);d.history??=[];d.history.push({at,action:"ACTION_CREATED",actor:clean(actor),details:action.number});return d;
}
export function updateAction(dossier,id,{status,actor,comment="",at=new Date().toISOString()}={}){
 if(!ACTION_STATUSES.includes(status)||!clean(actor))throw new Error("Statut ou auteur invalide.");const d=structuredClone(dossier),a=d.actions?.find(x=>x.id===id);if(!a)throw new Error("Action introuvable.");
 if(["Vérifiée","Rejetée","Annulée"].includes(a.status))throw new Error("Action clôturée non modifiable.");
 if(status==="Terminée — vérification requise"&&!clean(comment))throw new Error("Compte rendu d'exécution obligatoire.");
 if(status==="Annulée"&&!clean(comment))throw new Error("Motif d'annulation obligatoire.");
 if(status==="Vérifiée")throw new Error("La vérification relève du contrôle d'efficacité.");
 a.status=status;if(status==="Terminée — vérification requise")a.execution={completedAt:at,completedBy:clean(actor),comment:clean(comment)};
 if(status==="Annulée")a.cancellation={at,by:clean(actor),reason:clean(comment)};
 a.history.push({at,actor:clean(actor),action:"STATUS_CHANGED",details:status});d.history.push({at,action:"ACTION_STATUS_CHANGED",actor:clean(actor),details:a.number+" "+status});return d;
}
export function requestActionExtension(dossier,id,{newDueDate,reason,requestedBy,at=new Date().toISOString()}={}){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(String(newDueDate||""))||!clean(reason)||!clean(requestedBy))throw new Error("Nouvelle échéance, motif et demandeur obligatoires.");
 const d=structuredClone(dossier),a=d.actions?.find(x=>x.id===id);if(!a)throw new Error("Action introuvable.");if(["Vérifiée","Rejetée","Annulée"].includes(a.status))throw new Error("Action clôturée non prolongeable.");if(newDueDate<=a.dueDate)throw new Error("Nouvelle échéance doit être postérieure.");
 const e={id:"ext-"+Date.now(),originalDueDate:a.dueDate,requestedDueDate:newDueDate,reason:clean(reason),requestedBy:clean(requestedBy),requestedAt:at,status:"En attente",decision:null};a.extensions.push(e);a.status="En attente";a.history.push({at,actor:clean(requestedBy),action:"EXTENSION_REQUESTED"});return d;
}
export function decideActionExtension(dossier,id,extensionId,{decision,approver,comment,at=new Date().toISOString()}={}){
 if(!["Approuvée","Refusée"].includes(decision)||!clean(approver)||!clean(comment))throw new Error("Décision, approbateur et commentaire obligatoires.");const d=structuredClone(dossier),a=d.actions?.find(x=>x.id===id),e=a?.extensions?.find(x=>x.id===extensionId);if(!e||e.status!=="En attente")throw new Error("Demande introuvable ou déjà traitée.");e.status=decision;e.decision={by:clean(approver),at,comment:clean(comment)};if(decision==="Approuvée")a.dueDate=e.requestedDueDate;a.status="À faire";a.history.push({at,actor:clean(approver),action:"EXTENSION_"+decision});return d;
}