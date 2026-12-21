import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_GOD} from "../../src/solutions/devi/devi-domain.js";
import {validateRiskGrid,assessRisk,approveRiskAssessment} from "../../src/solutions/devi/risk-assessment.js";

test("la grille initiale est structurellement valide",()=>{
  assert.deepEqual(validateRiskGrid(DEFAULT_GOD),[]);
});

test("une évaluation calcule le NPR et conserve une photographie de la grille",()=>{
  const assessment=assessRisk({G:3,O:2,D:4},DEFAULT_GOD,{
    assessedBy:"Évaluateur AQ",at:"2026-12-20T12:00:00.000Z"
  });
  assert.equal(assessment.npr,24);
  assert.equal(assessment.severity,"Majeure");
  assert.equal(assessment.gridVersion,DEFAULT_GOD.version);
  assert.equal(assessment.labels.D,"Détection faible");
  assert.notEqual(assessment.gridSnapshot,DEFAULT_GOD);
});

test("un critère intégré manquant ou un évaluateur absent est refusé",()=>{
  const invalid=structuredClone(DEFAULT_GOD);
  invalid.scales.D[0].criterion="";
  assert.throws(()=>assessRisk({G:3,O:2,D:4},invalid,{assessedBy:"AQ"}),/critère justificatif/i);
  assert.throws(()=>assessRisk({G:3,O:2,D:4},DEFAULT_GOD,{assessedBy:" "}),/identifié/i);
});

test("une grille avec trou ou chevauchement dans les seuils est refusée",()=>{
  const invalid={...DEFAULT_GOD,thresholds:[
    {min:1,max:20,severity:"Mineure"},
    {min:22,max:50,severity:"Majeure"},
    {min:51,max:125,severity:"Critique"}
  ]};
  assert.ok(validateRiskGrid(invalid).length>0);
  assert.throws(()=>assessRisk({G:2,O:2,D:2},invalid,{
    assessedBy:"AQ"
  }),/seuils/i);
});

test("la validation AQ est distincte et conserve l'historique",()=>{
  const dossier={
    riskValidated:false,
    riskAssessment:assessRisk({G:2,O:2,D:2},DEFAULT_GOD,{assessedBy:"AQ opérationnelle"}),
    history:[]
  };
  assert.throws(()=>approveRiskAssessment(dossier,{validatedBy:"AQ manager",comment:" "}),/commentaire/i);
  const approved=approveRiskAssessment(dossier,{
    validatedBy:"AQ manager",comment:"Cotations et justifications revues."
  });
  assert.equal(approved.riskValidated,true);
  assert.equal(approved.riskAssessment.validation.validatedBy,"AQ manager");
  assert.equal(dossier.riskValidated,false);
  assert.equal(approved.history[0].action,"RISK_ASSESSMENT_APPROVED");
});

test("une évaluation validée ne peut pas être validée une seconde fois",()=>{
  const dossier={
    riskValidated:false,
    riskAssessment:assessRisk({G:2,O:2,D:2},DEFAULT_GOD,{assessedBy:"AQ"}),
    history:[]
  };
  const approved=approveRiskAssessment(dossier,{validatedBy:"AQ manager",comment:"Revue effectuée."});
  assert.throws(()=>approveRiskAssessment(approved,{
    validatedBy:"Autre approbateur",comment:"Deuxième validation."
  }),/déjà validée/i);
});

test("les échelles peuvent comporter six niveaux et étendre le NPR maximal",()=>{
  const grid=structuredClone(DEFAULT_GOD);
  for(const key of ["G","O","D"])grid.scales[key].push({value:6,label:"Niveau supplémentaire",criterion:"Critère intégré au niveau supplémentaire."});
  grid.thresholds[2].max=216;
  assert.deepEqual(validateRiskGrid(grid),[]);
  const assessment=assessRisk({G:6,O:6,D:6},grid,{assessedBy:"AQ"});
  assert.equal(assessment.npr,216);
  assert.equal(assessment.severity,"Critique");
  assert.equal(assessment.labels.G,"Niveau supplémentaire");
});
