/** QUALEXA DEVI 1.21 — Vérification d'efficacité, distincte de l'exécution. */
export const EFFECTIVENESS_METHODS=Object.freeze(["Revue documentaire","Observation terrain","Contrôle / essai","Analyse de tendance","Audit ciblé","Autre"]);
const clean=v=>String(v??"").trim();
export function createEffectivenessCheck(dossier,actionId,input,{at=new Date().toISOString()}={}){
 const a=dossier?.actions?.find(x=>x.id===actionId);
 if(!a)throw new Error("Action introuvable.");
 if(a.status!=="Terminée — vérification requise")throw new Error("L'action doit être terminée avant la vérification.");
 const {criteria,method,observationPeriod,operationsObserved,expectedResult,observedResult,owner,actor}=input||{};
 if(!clean(criteria)||!EFFECTIVENESS_METHODS.includes(method)||!clean(observationPeriod)||!Number.isInteger(Number(operationsObserved))||Number(operationsObserved)<1||!clean(expectedResult)||!clean(observedResult)||!clean(owner)||!clean(actor))throw new Error("Critères, méthode, période, opérations, résultats et responsables obligatoires.");
 const d=structuredClone(dossier),target=d.actions.find(x=>x.id===actionId);target.effectiveness={id:"eff-"+Date.now(),criteria:clean(criteria),method,observationPeriod:clean(observationPeriod),operationsObserved:Number(operationsObserved),expectedResult:clean(expectedResult),observedResult:clean(observedResult),owner:clean(owner),createdBy:clean(actor),createdAt:at,status:"À conclure",conclusion:null};target.status="En attente";d.history??=[];d.history.push({at,action:"EFFECTIVENESS_CHECK_CREATED",actor:clean(actor),details:target.number});return d;
}
export function concludeEffectivenessCheck(dossier,actionId,{decision,comment,verifiedBy,at=new Date().toISOString()}={}){
 if(!["Efficace","Inefficace"].includes(decision)||!clean(comment)||!clean(verifiedBy))throw new Error("Décision, justification et vérificateur obligatoires.");
 const d=structuredClone(dossier),a=d.actions?.find(x=>x.id===actionId),e=a?.effectiveness;if(!e||e.status!=="À conclure")throw new Error("Vérification introuvable ou déjà conclue.");
 e.status="Conclue";e.conclusion={decision,comment:clean(comment),verifiedBy:clean(verifiedBy),at};a.status=decision==="Efficace"?"Vérifiée":"Rejetée";a.history.push({at,actor:clean(verifiedBy),action:"EFFECTIVENESS_"+decision.toUpperCase(),details:clean(comment)});
 if(decision==="Inefficace")a.followUpRequired={type:"Réinvestigation / nouvelle action",reason:clean(comment),createdAt:at,status:"À traiter"};
 d.history??=[];d.history.push({at,action:"EFFECTIVENESS_CONCLUDED",actor:clean(verifiedBy),details:a.number+" — "+decision});return d;
}