import test from "node:test";
import assert from "node:assert/strict";
import { createLocalRiskiApi } from "../../src/solutions/riski/riski-local-api.js";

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
