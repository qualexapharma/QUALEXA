import test from "node:test";
import assert from "node:assert/strict";

import {
  CHECKLIST_MODES, INSPECT_TYPES, createChecklistTemplate,
  normalizeChecklistAnswers, formatInspectReference,
  createChecklistRealization, createInspectAuditEvent
} from "../../src/solutions/inspect/services/checklist-domain.js";

const baseTemplate = () => ({
  type: INSPECT_TYPES.AUDIT, mode: CHECKLIST_MODES.FREE, title: "Audit qualité",
  columns: [{ id: "question", title: "Point à vérifier" }, { id: "result", title: "Résultat" }],
  chapters: [{ id: "docs", title: "Documentation", items: [{ id: "item-1", label: "Procédure disponible ?" }] }]
});

test("un jeu unique de colonnes est partagé par tous les chapitres", () => {
  const model = createChecklistTemplate({
    ...baseTemplate(),
    chapters: [
      { id: "a", title: "Chapitre A", items: [{ id: "a1", label: "Point A" }] },
      { id: "b", title: "Chapitre B", items: [{ id: "b1", label: "Point B" }] }
    ]
  });
  assert.equal(model.columns.length, 2);
  assert.equal("columns" in model.chapters[0], false);
  assert.equal("columns" in model.chapters[1], false);
});

test("le modèle refuse une check-list sans colonne ou sans chapitre", () => {
  assert.throws(() => createChecklistTemplate({ ...baseTemplate(), columns: [] }), /au moins une colonne/);
  assert.throws(() => createChecklistTemplate({ ...baseTemplate(), chapters: [] }), /au moins un chapitre/);
});

test("les réponses sont limitées aux colonnes et points du modèle", () => {
  const model = createChecklistTemplate(baseTemplate());
  assert.deepEqual(normalizeChecklistAnswers(model, { "item-1": { result: "Conforme" } }), { "item-1": { result: "Conforme" } });
  assert.throws(() => normalizeChecklistAnswers(model, { "item-1": { unknown: "x" } }), /Colonne inconnue/);
  assert.throws(() => normalizeChecklistAnswers(model, { unknown: { result: "x" } }), /Point de contrôle inconnu/);
});

test("les références Audit et Inspection possèdent des préfixes distincts", () => {
  assert.equal(formatInspectReference(INSPECT_TYPES.AUDIT, 2026, 1), "AUD-2026-0001");
  assert.equal(formatInspectReference(INSPECT_TYPES.INSPECTION, 2026, 27), "INS-2026-0027");
  assert.throws(() => formatInspectReference("OTHER", 2026, 1), /AUDIT ou INSPECTION/);
});

test("une réalisation conserve un instantané indépendant du modèle", () => {
  const template = createChecklistTemplate(baseTemplate());
  const realization = createChecklistRealization({ template, reference: "AUD-2026-0001" });
  template.title = "Modèle modifié après coup";
  assert.equal(realization.templateSnapshot.title, "Audit qualité");
  assert.equal(realization.templateVersion, 1);
});

test("un événement de traçabilité exige un dossier, une action et un acteur", () => {
  const event = createInspectAuditEvent({ recordId: "record-1", action: "CREATED", actorId: "user-1" });
  assert.equal(event.source, "Q-INSPECT");
  assert.throws(() => createInspectAuditEvent({ action: "UPDATED", actorId: "user-1" }), /identifiant du dossier/);
});
