import test from "node:test";
import assert from "node:assert/strict";
import {
  ARCHIVE_SCHEMA_VERSION,
  createArchiveSnapshot,
  normalizeArchiveForRestore
} from "../../src/solutions/elogbook/services/archive-service.js";

test("l'archive inclut toutes les collections, compteurs et paramètres", () => {
  const database = {
    users: [{ id: "u1" }], companies: [{ id: "c1" }],
    structures: [{ id: "s1" }], equipment: [{ id: "eq1" }],
    entries: [{ id: "op1" }], audit_events: [{ id: "a1" }],
    registers: [{ id: "r1" }], operation_events: [{ id: "ev1" }],
    operation_counters: { "c1::26-12": 4 },
    reference_counters: { "EQ::c1::26-12": 2 },
    settings: { cleaning_validity_days: 5, company_structure: { "c1::Production": { cleaning_max_days: 3 } } }
  };
  const archive = createArchiveSnapshot(database, {
    exportedAt: "2026-12-19T10:00:00.000Z", exportedBy: "Admin"
  });
  assert.equal(archive.archive_schema_version, ARCHIVE_SCHEMA_VERSION);
  for (const key of ["users", "companies", "structures", "equipment", "entries", "audit_events", "registers", "operation_events"]) {
    assert.deepEqual(archive[key], database[key]);
  }
  assert.deepEqual(archive.operation_counters, database.operation_counters);
  assert.deepEqual(archive.reference_counters, database.reference_counters);
  assert.deepEqual(archive.settings, database.settings);
});

test("l'archive est indépendante de la base après sa création", () => {
  const database = { equipment: [{ id: "eq1" }], entries: [] };
  const archive = createArchiveSnapshot(database);
  archive.equipment[0].id = "changed";
  assert.equal(database.equipment[0].id, "eq1");
});

test("la restauration d'une archive complète conserve structures et registres", () => {
  const archive = createArchiveSnapshot({
    users: [{ id: "u1", username: "alice" }],
    companies: [{ id: "c1" }], structures: [{ id: "s1" }],
    equipment: [{ id: "eq1" }], entries: [{ id: "op1" }],
    audit_events: [{ id: "a1" }], registers: [{ id: "r1" }],
    operation_events: [{ id: "ev1" }],
    operation_counters: { c: 1 }, reference_counters: { EQ: 2 },
    settings: { cleaning_validity_days: 4 }
  });
  const restored = normalizeArchiveForRestore(archive, {
    adminSeed: { id: "admin", username: "admin", role: "global_admin" }
  });
  assert.deepEqual(restored.structures, [{ id: "s1" }]);
  assert.deepEqual(restored.registers, [{ id: "r1" }]);
  assert.deepEqual(restored.operation_events, [{ id: "ev1" }]);
  assert.deepEqual(restored.reference_counters, { EQ: 2 });
  assert.equal(restored.users[0].id, "admin");
});

test("les anciennes archives restent importables avec des collections facultatives absentes", () => {
  const restored = normalizeArchiveForRestore({
    equipment: [{ id: "eq1" }], entries: [{ id: "op1" }],
    companies: [{ id: "c1" }]
  });
  assert.deepEqual(restored.structures, []);
  assert.deepEqual(restored.registers, []);
  assert.deepEqual(restored.operation_events, []);
  assert.deepEqual(restored.reference_counters, {});
});

test("refuse une archive sans les collections minimales historiques", () => {
  assert.throws(() => normalizeArchiveForRestore({ equipment: [] }), /ARCHIVE_EQUIPMENT_AND_ENTRIES_REQUIRED/);
});
