import { summarizeReviewGovernance } from "../../src/solutions/riski/riski-dashboard.js";
import test from "node:test";
import assert from "node:assert/strict";
import { buildReviewChecklist, validateReviewCompletion, buildActionFollowUp } from "../../src/solutions/riski/riski-governance.js";

test("review checklist covers each risk, each action and residual assessment for developed AMDEC", () => {
  const checklist = buildReviewChecklist({
    method: "amdec_developpee",
    risks: [{ id: "r1", failure_mode: "Défaut", actions: [{ id: "a1", description: "Contrôle" }] }]
  });
  assert.ok(checklist.some(item => item.id === "risk:r1:residual"));
  assert.ok(checklist.some(item => item.id === "action:a1"));
  assert.equal(checklist.length, 6);
});

test("review completion rejects missing confirmations and empty conclusion", () => {
  const analysis = { method: "amdec_simple", risks: [{ id: "r1", failure_mode: "Défaut", actions: [] }] };
  const incomplete = validateReviewCompletion(analysis, { reviewedAt: "2026-12-22", conclusion: "" });
  assert.equal(incomplete.valid, false);
  assert.ok(incomplete.errors.includes("QRI_REVIEW_CHECKLIST_INCOMPLETE"));
  const ids = buildReviewChecklist(analysis).map(item => item.id);
  const complete = validateReviewCompletion(analysis, { reviewedAt: "2026-12-22", conclusion: "Aucun changement significatif.", confirmedItemIds: ids });
  assert.equal(complete.valid, true);
  const future = validateReviewCompletion(analysis, { reviewedAt: "2026-12-23", conclusion: "À revoir", confirmedItemIds: ids }, "2026-12-22");
  assert.ok(future.errors.includes("QRI_REVIEW_DATE_INVALID"));
});

test("action follow-up prioritizes overdue actions and identifies upcoming due dates", () => {
  const rows = buildActionFollowUp([{ id: "a", analysis_number: "QR-2026-0001", title: "Processus", risks: [
    { id: "r1", failure_mode: "Défaut critique", initial_npr: 80, actions: [
      { id: "late", description: "Action en retard", status: "planned", due_date: "2026-12-20" },
      { id: "soon", description: "Action proche", status: "in_progress", due_date: "2026-12-26" },
      { id: "none", description: "Sans date", status: "planned" },
      { id: "done", description: "Réalisée", status: "completed", due_date: "2026-12-01" }
    ] }
  ] }], "2026-12-22T12:00:00Z");
  assert.deepEqual(rows.map(item => item.dueState), ["overdue", "due_soon", "no_due_date", "not_applicable"]);
  assert.equal(rows[0].daysRemaining, -2);
});

test("action follow-up rejects invalid reference or due dates", () => {
  assert.throws(() => buildActionFollowUp([], "not-a-date"), /QRI_REVIEW_DATE_INVALID/);
  assert.throws(() => buildActionFollowUp([{ risks: [{ actions: [{ due_date: "bad-date" }] }] }], "2026-12-22"), /QRI_ACTION_DUE_DATE_INVALID/);
});

test("review governance separates overdue, due today, scheduled and unscheduled analyses", () => {
  const rows = summarizeReviewGovernance([
    { id: "1", status: "approved", next_review_at: "2026-12-20T00:00:00.000Z" },
    { id: "2", status: "approved", next_review_at: "2026-12-22T00:00:00.000Z" },
    { id: "3", status: "draft", next_review_at: "2027-01-15T00:00:00.000Z" },
    { id: "4", status: "draft" },
    { id: "5", status: "closed" }
  ], "2026-12-22T12:00:00.000Z");
  assert.equal(rows.overdue, 1);
  assert.equal(rows.dueToday, 1);
  assert.equal(rows.scheduled, 1);
  assert.equal(rows.notScheduled, 1);
  assert.equal(rows.notApplicable, 1);
});
