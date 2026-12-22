import test from "node:test";
import assert from "node:assert/strict";
import { normalizeAuditEvent, summarizeAuditChanges, normalizeHistoryPage } from "../../src/solutions/riski/riski-history.js";

test("audit history normalizes known and unknown event labels", () => {
  const known = normalizeAuditEvent({ id: "12", event_type: "ANALYSIS_CREATED", created_at: "2026-12-22T10:00:00Z" });
  assert.equal(known.label, "Création de l'analyse");
  assert.equal(known.id, 12);
  assert.equal(normalizeAuditEvent({ event_type: "CUSTOM_EVENT" }).label, "CUSTOM_EVENT");
});

test("audit change summary exposes only allowlisted changed fields", () => {
  const changes = summarizeAuditChanges({
    before_data: { title: "Avant", password_hash: "secret", status: "draft" },
    after_data: { title: "Après", password_hash: "other-secret", status: "draft" }
  });
  assert.deepEqual(changes, [{ field: "title", before: "Avant", after: "Après" }]);
});

test("history pagination clamps page size and validates cursor", () => {
  assert.deepEqual(normalizeHistoryPage({ limit: 500, beforeId: "42" }), { limit: 100, beforeId: 42 });
  assert.throws(() => normalizeHistoryPage({ limit: 0 }), /QRI_HISTORY_LIMIT_INVALID/);
  assert.throws(() => normalizeHistoryPage({ beforeId: "invalid" }), /QRI_HISTORY_CURSOR_INVALID/);
});
