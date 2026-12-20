/**
 * QUALEXA DEVI v1.30 — Cadre de contrôle des suggestions IA.
 * Le module ne prend aucune décision qualité et ne modifie aucun dossier.
 */
export const AI_ALLOWED_TASKS=Object.freeze(["draft-description","completeness-check","investigation-questions","inconsistency-detection","similarity-suggestion","report-draft","trend-summary"]);
export const AI_FORBIDDEN_DECISIONS=Object.freeze(["set-severity","confirm-root-cause","approve","sign","close","release-lot","decide-capa"]);
export function createAiRequest({task, dossierId, input, requestedBy}={}) {
 if(!AI_ALLOWED_TASKS.includes(task)) throw new Error("Tâche IA non autorisée.");
 if(!String(dossierId??"").trim()||!String(requestedBy??"").trim()) throw new Error("Dossier et demandeur obligatoires.");
 return {id:crypto.randomUUID(),task,dossierId,input:input??{},requestedBy,status:"À analyser",createdAt:new Date().toISOString(),result:null,review:null,applied:false};
}
export function recordAiSuggestion(request,{content,limitations=[],model,at=new Date().toISOString()}={}) {
 if(!request||request.status!=="À analyser") throw new Error("Demande IA non disponible.");
 if(!String(content??"").trim()) throw new Error("Suggestion vide.");
 if(!String(model??"").trim()) throw new Error("Modèle IA à tracer.");
 return {...request,status:"À vérifier par un utilisateur",result:{content:content.trim(),limitations:[...limitations],model,generatedAt:at},applied:false};
}
export function reviewAiSuggestion(request,{reviewer,decision,comment,at=new Date().toISOString()}={}) {
 if(request?.status!=="À vérifier par un utilisateur") throw new Error("Aucune suggestion à vérifier.");
 if(!String(reviewer??"").trim()||!String(comment??"").trim()) throw new Error("Vérificateur et commentaire obligatoires.");
 if(!["Acceptée comme aide","Rejetée"].includes(decision)) throw new Error("Décision de revue invalide.");
 return {...request,status:decision==="Rejetée"?"Rejetée":"Vérifiée — saisie manuelle requise",review:{reviewer,decision,comment,at},applied:false};
}
