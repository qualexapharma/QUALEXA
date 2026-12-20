/**
 * QUALEXA DEVI v1.32 — Politique et exercices de continuité.
 * Ce registre ne réalise aucun backup : il décrit les exigences et les preuves attendues.
 */
export const BACKUP_FREQUENCIES=["Quotidienne","Hebdomadaire","Mensuelle","Avant changement majeur"];
export const RECOVERY_TEST_STATUSES=["Planifié","Réussi","Échoué","Bloqué"];
export function createContinuityPlan({owner,rpo,rto,scope,frequency,retention,storageLocation,at=new Date().toISOString()}={}) {
 if(![owner,rpo,rto,scope,frequency,retention,storageLocation].every(v=>String(v??"").trim())) throw new Error("Tous les paramètres de continuité sont obligatoires.");
 if(!BACKUP_FREQUENCIES.includes(frequency)) throw new Error("Fréquence de sauvegarde invalide.");
 if(!/^\d+\s*(min|h|j)$/i.test(rpo)||!/^\d+\s*(min|h|j)$/i.test(rto)) throw new Error("RPO et RTO doivent être exprimés en min, h ou j.");
 return {id:crypto.randomUUID(),owner,rpo,rto,scope,frequency,retention,storageLocation,status:"Brouillon",createdAt:at,approvals:[],recoveryTests:[],history:[{action:"Plan créé",at}]};
}
export function approveContinuityPlan(plan,{approver,comment,at=new Date().toISOString()}={}) {
 if(plan?.status!=="Brouillon") throw new Error("Seul un plan brouillon peut être approuvé.");
 if(!String(approver??"").trim()||approver===plan.owner||!String(comment??"").trim()) throw new Error("Approbateur distinct et commentaire obligatoires.");
 return {...plan,status:"Approuvé",approvals:[...plan.approvals,{approver,comment,at}],history:[...plan.history,{action:"Plan approuvé",approver,at}]};
}
export function recordRecoveryTest(plan,{status,performedBy,actualRpo,actualRto,evidence,comment,at=new Date().toISOString()}={}) {
 if(plan?.status!=="Approuvé") throw new Error("Le plan doit être approuvé avant un exercice.");
 if(!RECOVERY_TEST_STATUSES.includes(status)||status==="Planifié") throw new Error("Résultat d'exercice invalide.");
 if(![performedBy,actualRpo,actualRto,evidence,comment].every(v=>String(v??"").trim())) throw new Error("Exécutant, résultats, preuve et commentaire obligatoires.");
 const test={id:crypto.randomUUID(),status,performedBy,actualRpo,actualRto,evidence,comment,at};
 return {...plan,recoveryTests:[...plan.recoveryTests,test],history:[...plan.history,{action:"Exercice de restauration enregistré",status,at}]};
}
export function continuityReadiness(plan) {
 const latest=plan?.recoveryTests?.at(-1);
 return {approved:plan?.status==="Approuvé",hasRecoveryTest:Boolean(latest),latestRecoveryStatus:latest?.status??"Non testé",ready:plan?.status==="Approuvé"&&latest?.status==="Réussi"};
}
