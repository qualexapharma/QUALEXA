/**
 * QUALEXA DEVI v1.34 — Revue de stabilisation et critères de sortie.
 * Le statut final reste une décision humaine documentée ; aucun feu vert automatique GxP.
 */
export const RELEASE_GATES=["requirementsReviewed","criticalTestsPassed","securityReviewed","dataMigrationVerified","backupRestoreTested","auditReviewed","trainingReady","knownIssuesAssessed","documentationApproved","ownerApproval"];
export function createStabilizationReview({version,reviewOwner,scope,at=new Date().toISOString()}={}) {
 if(![version,reviewOwner,scope].every(v=>String(v??"").trim())) throw new Error("Version, responsable et périmètre obligatoires.");
 return {id:crypto.randomUUID(),version,reviewOwner,scope,checks:Object.fromEntries(RELEASE_GATES.map(k=>[k,{status:"À évaluer",evidence:"",comment:""}])),status:"En préparation",createdAt:at,decision:null,history:[{action:"Revue de stabilisation créée",at}]};
}
export function updateReleaseGate(review,key,{status,evidence,comment}={}) {
 if(!review||!RELEASE_GATES.includes(key)) throw new Error("Critère de sortie inconnu.");
 if(!["Conforme","Non conforme","Non applicable"].includes(status)) throw new Error("Statut de critère invalide.");
 if(!String(evidence??"").trim()||!String(comment??"").trim()) throw new Error("Preuve et commentaire obligatoires.");
 const checks={...review.checks,[key]:{status,evidence,comment}};
 return {...review,checks,status:"En revue"};
}
export function decideStabilization(review,{approver,decision,comment,at=new Date().toISOString()}={}) {
 if(!review||review.status==="Clôturée") throw new Error("Revue indisponible.");
 if(!String(approver??"").trim()||approver===review.reviewOwner||!String(comment??"").trim()) throw new Error("Approbateur indépendant et commentaire obligatoires.");
 const unresolved=RELEASE_GATES.filter(k=>review.checks[k].status==="À évaluer");
 const failed=RELEASE_GATES.filter(k=>review.checks[k].status==="Non conforme");
 const incomplete=RELEASE_GATES.filter(k=>review.checks[k].status==="Non applicable"&&!review.checks[k].comment);
 if(decision==="Prêt pour étape de qualification"&&(unresolved.length||failed.length||incomplete.length)) throw new Error("Critères de sortie non satisfaits.");
 if(!["Prêt pour étape de qualification","À poursuivre"].includes(decision)) throw new Error("Décision invalide.");
 return {...review,status:"Clôturée",decision:{decision,approver,comment,at},history:[...review.history,{action:"Décision de stabilisation",decision,approver,at}]};
}
