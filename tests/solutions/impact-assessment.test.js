import test from "node:test";
import assert from "node:assert/strict";
import {IMPACT_DOMAINS, assessImpact, approveImpactAssessment} from "../../src/solutions/devi/impact-assessment.js";

const complete = Object.fromEntries(IMPACT_DOMAINS.map(d => [d.id, {
  status: "Aucun impact", comment: ""
}]));

test("une évaluation complète conserve séparément chaque domaine", () => {
  const entries = structuredClone(complete);
  entries.patient = {status:"À déterminer",comment:"Données de pharmacovigilance à vérifier."};
  const result = assessImpact(entries,{assessedBy:"AQ",rationale:"Évaluation initiale documentée."});
  assert.equal(result.domains.patient.status,"À déterminer");
  assert.equal(result.domains.productQuality.status,"Aucun impact");
  assert.equal(result.approval,null);
});

test("un domaine manquant ou une conclusion inconnue est refusé", () => {
  const entries = structuredClone(complete);
  delete entries.patient;
  assert.throws(()=>assessImpact(entries,{assessedBy:"AQ",rationale:"Analyse"}),/Patient/);
  entries.patient = {status:"À déterminer",comment:" "};
  assert.throws(()=>assessImpact(entries,{assessedBy:"AQ",rationale:"Analyse"}),/informations manquantes/);
});

test("impact identifié et non applicable exigent une justification", () => {
  const entries = structuredClone(complete);
  entries.batch = {status:"Impact identifié",comment:" "};
  assert.throws(()=>assessImpact(entries,{assessedBy:"AQ",rationale:"Analyse"}),/impact identifié/);
  entries.batch = {status:"Non applicable",comment:" "};
  assert.throws(()=>assessImpact(entries,{assessedBy:"AQ",rationale:"Analyse"}),/non applicable/);
});

test("les dispositions de lots exigent lots, type autorisé et justification", () => {
  assert.throws(()=>assessImpact(complete,{assessedBy:"AQ",rationale:"Analyse",lotDispositions:[{type:"Mise en quarantaine / blocage",lots:"",rationale:""}]}),/lots concernés/);
  const result=assessImpact(complete,{assessedBy:"AQ",rationale:"Analyse",lotDispositions:[{type:"Rejet",lots:"L26001",rationale:"Résultat non conforme confirmé."}]});
  assert.equal(result.lotDispositions[0].type,"Rejet");
});

test("l'approbation est séparée et non répétable", () => {
  const dossier={impactAssessment:assessImpact(complete,{assessedBy:"AQ",rationale:"Évaluation documentée."}),history:[]};
  const approved=approveImpactAssessment(dossier,{approvedBy:"AQ manager",comment:"Revue effectuée."});
  assert.equal(approved.impactAssessment.approval.approvedBy,"AQ manager");
  assert.equal(dossier.impactAssessment.approval,null);
  assert.throws(()=>approveImpactAssessment(approved,{approvedBy:"AQ",comment:"Encore"}),/déjà approuvée/);
});
