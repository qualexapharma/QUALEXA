/**
 * QUALEXA DEVI v1.31 — Matrice de validation du système informatisé.
 * Référentiel de tests et traçabilité exigences/tests : aucune revendication de validation GxP.
 */
export const VALIDATION_STATUSES=["À tester","Réussi","Échoué","Bloqué","Non applicable"];
export function createValidationCase({id,requirement,objective,steps,expectedResult,criticality="Majeure",owner}={}) {
 for(const [k,v] of Object.entries({id,requirement,objective,expectedResult,owner})) if(!String(v??"").trim()) throw new Error("Champ obligatoire manquant : "+k);
 if(!Array.isArray(steps)||!steps.length) throw new Error("Étapes de test obligatoires.");
 if(!["Critique","Majeure","Mineure"].includes(criticality)) throw new Error("Criticité de test invalide.");
 return {id,requirement,objective,steps:[...steps],expectedResult,criticality,owner,status:"À tester",actualResult:"",evidence:[],executedBy:null,executedAt:null,deviationRef:null,review:null};
}
export function recordTestExecution(testCase,{status,actualResult,executedBy,evidence=[],deviationRef=null,at=new Date().toISOString()}={}) {
 if(!testCase||testCase.status!=="À tester"&&testCase.status!=="Bloqué") throw new Error("Cas de test non disponible pour exécution.");
 if(!VALIDATION_STATUSES.includes(status)||status==="À tester") throw new Error("Statut d'exécution invalide.");
 if(!String(actualResult??"").trim()||!String(executedBy??"").trim()) throw new Error("Résultat observé et exécutant obligatoires.");
 if(status==="Échoué"&&!String(deviationRef??"").trim()) throw new Error("Un échec doit être lié à une anomalie ou déviation.");
 if(status==="Réussi"&&!evidence.length) throw new Error("Une preuve est obligatoire pour un test réussi.");
 return {...testCase,status,actualResult,executedBy,executedAt:at,evidence:[...evidence],deviationRef};
}
export function reviewValidationCase(testCase,{reviewer,comment,at=new Date().toISOString()}={}) {
 if(!["Réussi","Échoué","Bloqué","Non applicable"].includes(testCase?.status)) throw new Error("Le test doit être exécuté avant revue.");
 if(!String(reviewer??"").trim()||!String(comment??"").trim()) throw new Error("Relecteur et commentaire obligatoires.");
 return {...testCase,review:{reviewer,comment,at}};
}
export function validationSummary(cases=[]) {
 const total=cases.length,counts=Object.fromEntries(VALIDATION_STATUSES.map(s=>[s,cases.filter(c=>c.status===s).length]));
 return {total,counts,unresolved:counts["À tester"]+counts["Échoué"]+counts["Bloqué"],allPassed:total>0&&counts["Réussi"]===total};
}
