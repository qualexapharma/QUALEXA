import test from "node:test";
import assert from "node:assert/strict";
import { exportRiskPortfolioCsv } from "../../src/solutions/riski/riski-export.js";

/** Vérifie l'export d'un dossier sans risque et la présence des en-têtes structurés. */
test("CSV export keeps an analysis even when no risk has been entered", () => {
  const csv = exportRiskPortfolioCsv([{ analysis_number: "QR-2026-0001", title: "Analyse test", method: "amdec_simple", risks: [] }]);
  assert.match(csv, /Référence analyse/);
  assert.match(csv, /QR-2026-0001/);
  assert.match(csv, /Analyse test/);
});

/** Vérifie l'échappement CSV des séparateurs, guillemets et caractères multilignes. */
test("CSV export escapes quotes and preserves risk and action data", () => {
  const csv = exportRiskPortfolioCsv([{
    analysis_number: "QR-2026-0002",
    title: 'Analyse, "ligne 2"',
    method: "amdec_developpee",
    next_review_at: "2027-01-01T00:00:00.000Z",
    reviews: [{ reviewed_at: "2026-12-22", conclusion: "Acceptable" }],
    risks: [{
      id: "risk-1", failure_mode: "Défaut",
      causes: ["Cause A", "Cause B"], severity: 3, occurrence: 2, detectability: 2, initial_npr: 12, residual_npr: 4,
      actions: [{ id: "action-1", description: "Contrôle, renforcé", responsible_name: "AQ", due_date: "2026-12-30", status: "planned" }]
    }]
  }]);
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"Analyse, ""ligne 2"""'));
  assert.ok(csv.includes('"Contrôle, renforcé"'));
  assert.ok(csv.includes("2027-01-01T00:00:00.000Z"));
});
