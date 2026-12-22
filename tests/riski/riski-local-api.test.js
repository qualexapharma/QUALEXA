import test from "node:test";
import assert from "node:assert/strict";
import { createLocalRiskiApi } from "../../src/solutions/riski/riski-local-api.js";

// Crée un stockage mémoire isolé afin que les tests ne touchent jamais le navigateur réel.
function createMemoryStorage() {
  const values = new Map();
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); }
  };
}

test("Q-RISKI local API creates, lists and retrieves an analysis", async () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const api = createLocalRiskiApi();
    const created = await api.create({
      title: "Analyse processus test",
      method: "amdec_simple",
      objective: "Évaluer les risques du processus",
      scope: "Étapes de fabrication"
    });
    assert.ok(created.analysis_number.startsWith("QR-"));
    assert.equal(created.analysis_number.length, 12);
    assert.equal((await api.list({ query: "processus test" })).length, 1);
    assert.equal((await api.get(created.id)).title, "Analyse processus test");
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("Q-RISKI local API rejects invalid ratings and preserves residual-risk controls", async () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const api = createLocalRiskiApi();
    const created = await api.create({
      title: "Analyse test",
      method: "amdec_developpee",
      objective: "Évaluer",
      scope: "Périmètre test"
    });
    await assert.rejects(api.addRisk(created.id, {
      failure_mode: "Défaillance", severity: 6, occurrence: 2, detectability: 2
    }), { message: "QRI_INVALID_SCORE" });
    const risk = await api.addRisk(created.id, {
      failure_mode: "Défaillance", severity: 3, occurrence: 2, detectability: 2
    });
    await assert.rejects(api.assessResidual(created.id, risk.id, {
      severity: 2, occurrence: 2, detectability: 2
    }), { message: "QRI_RESIDUAL_REQUIRES_IMPLEMENTED_CONTROL" });
    await api.addAction(created.id, risk.id, { description: "Contrôle documenté", status: "completed" });
    const residual = await api.assessResidual(created.id, risk.id, {
      severity: 2, occurrence: 2, detectability: 2
    });
    assert.equal(residual.residual_npr, 8);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});

test("Q-RISKI local API normalizes actions, residual scores and schedules the next review", async () => {
  const previous = globalThis.localStorage;
  globalThis.localStorage = createMemoryStorage();
  try {
    const api = createLocalRiskiApi();
    const analysis = await api.create({
      title: "Planification des réexamens",
      method: "amdec_developpee",
      objective: "Vérifier les risques",
      scope: "Processus de test"
    });
    const risk = await api.addRisk(analysis.id, {
      failure_mode: "Défaillance du contrôle",
      processStep: "Étape 1",
      severity: 3,
      occurrence: 2,
      detectability: 2
    });
    assert.equal(risk.process_step, "Étape 1");
    const action = await api.addAction(analysis.id, risk.id, {
      description: "Contrôle documenté",
      responsibleName: "Responsable AQ",
      dueDate: "2026-12-30",
      status: "planned"
    });
    assert.equal(action.responsible_name, "Responsable AQ");
    assert.equal(action.due_date, "2026-12-30");
    await api.updateAction(analysis.id, risk.id, action.id, { status: "completed" });
    const residual = await api.assessResidual(analysis.id, risk.id, {
      severity: 2, occurrence: 2, detectability: 1
    });
    const refreshed = await api.get(analysis.id);
    assert.equal(refreshed.risks[0].residual_npr, 4);
    assert.equal(refreshed.risks[0].residual_severity, 2);
    const { buildReviewChecklist } = await import("../../src/solutions/riski/riski-governance.js");
    const confirmedItemIds = buildReviewChecklist(refreshed).map(item => item.id);
    const review = await api.createReview(analysis.id, {
      reviewedAt: "2026-12-22",
      intervalDays: 365,
      conclusion: "Les mesures sont suivies et le risque résiduel est documenté.",
      confirmedItemIds
    });
    assert.equal(review.interval_days, 365);
    assert.equal(review.next_review_at, "2027-12-22T00:00:00.000Z");
    assert.equal((await api.get(analysis.id)).next_review_at, review.next_review_at);
  } finally {
    if (previous === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = previous;
  }
});
