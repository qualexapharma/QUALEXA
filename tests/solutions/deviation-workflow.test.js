import test from "node:test";
import assert from "node:assert/strict";
import {
  createDeviationDossier,
  validateDeviationDossier,
  recordDeviationQualification,
  recordImpactAssessment,
  addContainmentMeasure,
  moveDeviationStage
} from "../../src/solutions/devi/deviation-workflow.js";

const sourceEvent = {
  id: "evt-1",
  number: "EVT-2026-0001",
  description: "Écart constaté pendant une opération de fabrication.",
  companyId: "MERINAL",
  structureId: "M1",
  observedAt: "2026-12-20T09:30",
  orientation: "deviation",
  product: "Produit A",
  lots: "LOT-001"
};

test("un dossier est initialisé avec son événement source et ses sections", () => {
  const dossier = createDeviationDossier(sourceEvent, {
    id: "dev-1",
    number: "DEV-2026-0001",
    createdAt: "2026-12-20T10:00:00.000Z"
  });
  assert.equal(dossier.eventNumber, "EVT-2026-0001");
  assert.equal(dossier.companyId, "MERINAL");
  assert.equal(dossier.impactAssessment.patient, "À déterminer");
  assert.deepEqual(dossier.containment, []);
  assert.equal(dossier.stage, "À compléter");
  assert.deepEqual(validateDeviationDossier(dossier), []);
});

test("la création refuse un événement sans description ou une référence absente", () => {
  assert.throws(() => createDeviationDossier({...sourceEvent, description:" "}, {
    number:"DEV-2026-0002"
  }), /description/i);
  assert.throws(() => createDeviationDossier(sourceEvent), /référence/i);
});

test("la qualification exige une décision, une justification et un acteur", () => {
  const dossier = createDeviationDossier(sourceEvent, {id:"dev-2",number:"DEV-2026-0002"});
  assert.throws(() => recordDeviationQualification(dossier, {
    decision:"Déviation", rationale:" ", actor:"AQ"
  }), /justification/i);
  const updated = recordDeviationQualification(dossier, {
    decision:"Déviation", rationale:"Écart confirmé après revue initiale.", actor:"AQ"
  });
  assert.equal(updated.status, "Déviation confirmée");
  assert.equal(updated.stage, "Évaluation du risque");
  assert.equal(dossier.qualification.decision, "À qualifier");
});

test("l'évaluation d'impact distingue absence d'impact et impact à déterminer", () => {
  const dossier = createDeviationDossier(sourceEvent, {id:"dev-3",number:"DEV-2026-0003"});
  const updated = recordImpactAssessment(dossier, {
    productQuality:"À déterminer",
    patient:"Aucun impact",
    rationale:"Évaluation préliminaire documentée."
  }, {actor:"AQ"});
  assert.equal(updated.impactAssessment.productQuality, "À déterminer");
  assert.equal(updated.impactAssessment.patient, "Aucun impact");
  assert.throws(() => recordImpactAssessment(dossier, {
    patient:"Non connu", rationale:"Justification."
  }), /invalide/i);
});

test("le confinement exige une description, un responsable et une échéance", () => {
  const dossier = createDeviationDossier(sourceEvent, {id:"dev-4",number:"DEV-2026-0004"});
  assert.throws(() => addContainmentMeasure(dossier, {
    description:"Isoler le lot", owner:"", dueDate:"2026-12-21"
  }), /responsable/i);
  const updated = addContainmentMeasure(dossier, {
    type:"Quarantaine", description:"Mettre le lot en quarantaine.",
    owner:"Responsable AQ", dueDate:"2026-12-21"
  });
  assert.equal(updated.containment[0].status, "À réaliser");
  assert.equal(dossier.containment.length, 0);
});

test("les transitions ne sautent pas d'étape et ne clôturent pas directement", () => {
  const dossier = createDeviationDossier(sourceEvent, {id:"dev-5",number:"DEV-2026-0005"});
  assert.throws(() => moveDeviationStage(dossier, "Confinement", {
    actor:"AQ", rationale:"Passage direct."
  }), /ordre/i);
  assert.throws(() => moveDeviationStage(dossier, "Clôturée", {
    actor:"AQ", rationale:"Tentative de clôture."
  }), /approbation/i);
  const updated = moveDeviationStage(dossier, "Qualification AQ", {
    actor:"AQ", rationale:"Dossier reçu pour qualification."
  });
  assert.equal(updated.stage, "Qualification AQ");
  assert.equal(dossier.stage, "À compléter");
});

test("le dossier conserve les champs nécessaires au tableau de suivi AQ", () => {
  const dossier = createDeviationDossier({
    ...sourceEvent,
    designation: "Produit fini A",
    lots: "LOT-001 / LOT-002",
    impactedQuantity: "125",
    impactedUnit: "kg",
    type: "Process",
    initialClassification: "Majeure"
  }, {
    id: "dev-register",
    number: "DEV-2026-0100",
    createdAt: "2026-12-20T11:15:00.000Z"
  });
  assert.equal(dossier.createdAt, "2026-12-20T11:15:00.000Z");
  assert.equal(dossier.designation, "Produit fini A");
  assert.equal(dossier.lots, "LOT-001 / LOT-002");
  assert.equal(dossier.impactedQuantity, "125");
  assert.equal(dossier.impactedUnit, "kg");
  assert.equal(dossier.type, "Process");
  assert.equal(dossier.initialClassification, "Majeure");
  assert.equal(dossier.finalClassification, "À déterminer");
  assert.equal(dossier.aqAcceptedAt, null);
});
