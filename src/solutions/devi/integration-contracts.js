/**
 * QUALEXA DEVI v1.30 — Décrit les contrats d'intégration sans activer de connexion externe.
 * Les adaptateurs réels devront être raccordés à CORE et validés séparément.
 */
export const INTEGRATION_TARGETS = Object.freeze({
 CORE:["identity","organization","authorization","signature","audit"],
 ELOGBOOK:["operational-event","source-reference"],
 CAPA:["action-handoff","status-return","cross-reference"],
 RISKI:["risk-reference","assessment-summary"],
 CLEAN:["cleaning-event","equipment-reference"],
 QA_ACADEMY:["training-assignment","completion-evidence"]
});
const allowed = new Set(Object.keys(INTEGRATION_TARGETS));
export function defineIntegration(target,{direction, dataTypes, owner, purpose}={}) {
 if(!allowed.has(target)) throw new Error("Cible d’intégration QUALEXA inconnue.");
 if(!["entrant","sortant","bidirectionnel"].includes(direction)) throw new Error("Direction d’intégration invalide.");
 if(!Array.isArray(dataTypes)||!dataTypes.length||dataTypes.some(x=>!INTEGRATION_TARGETS[target].includes(x))) throw new Error("Types de données non autorisés pour cette cible.");
 if(!String(owner??"").trim()||!String(purpose??"").trim()) throw new Error("Responsable et finalité obligatoires.");
 return {id:crypto.randomUUID(),target,direction,dataTypes:[...new Set(dataTypes)],owner:owner.trim(),purpose:purpose.trim(),status:"À spécifier",enabled:false,createdAt:new Date().toISOString(),approvals:[],history:[{action:"Contrat défini",at:new Date().toISOString()}]};
}
export function approveIntegration(contract,{approver,comment,at=new Date().toISOString()}={}) {
 if(!contract||contract.status!=="À spécifier") throw new Error("Seul un contrat à spécifier peut être soumis à approbation.");
 if(!String(approver??"").trim()||!String(comment??"").trim()) throw new Error("Approbateur et justification obligatoires.");
 if(approver===contract.owner) throw new Error("Le responsable du contrat ne peut pas l’approuver seul.");
 return {...contract,status:"Approuvé pour conception",enabled:false,approvals:[...contract.approvals,{approver,comment,at}],history:[...contract.history,{action:"Contrat approuvé pour conception",approver,at}]};
}
export function integrationReadiness(contract) {
 const checks=["mapping","authentication","authorization","errorHandling","reconciliation","audit","validation","monitoring"];
 const completed=checks.filter(k=>contract?.readiness?.[k]===true);
 return {checks,completed,ready:completed.length===checks.length&&contract?.status==="Validé",missing:checks.filter(k=>contract?.readiness?.[k]!==true)};
}
