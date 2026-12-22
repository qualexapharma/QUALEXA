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
    reagents: [{ id: "rg1", reference: "LOT-1" }],
    spare_parts: [{ id: "sp1", reference: "REF-1" }],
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
  for (const key of ["users", "companies", "structures", "equipment", "reagents", "spare_parts", "entries", "audit_events", "registers", "operation_events"]) {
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
    equipment: [{ id: "eq1" }], reagents: [{ id: "rg1" }], spare_parts: [{ id: "sp1" }], entries: [{ id: "op1" }],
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
  assert.deepEqual(restored.reagents, [{ id: "rg1" }]);
  assert.deepEqual(restored.spare_parts, [{ id: "sp1" }]);
  assert.deepEqual(restored.operation_events, [{ id: "ev1" }]);
  assert.deepEqual(restored.reference_counters, { EQ: 2 });
  assert.equal(restored.users.at(-1).id, "admin");
});

test("les anciennes archives restent importables avec des collections facultatives absentes", () => {
  const restored = normalizeArchiveForRestore({
    schema_version: 3, users: [],
    equipment: [{ id: "eq1" }], entries: [{ id: "op1" }],
    companies: [{ id: "c1" }]
  });
  assert.deepEqual(restored.structures, []);
  assert.deepEqual(restored.reagents, []);
  assert.deepEqual(restored.spare_parts, []);
  assert.deepEqual(restored.registers, []);
  assert.deepEqual(restored.operation_events, []);
  assert.deepEqual(restored.reference_counters, {});
});

test("refuse une archive sans les collections minimales historiques", () => {
  assert.throws(() => normalizeArchiveForRestore({ equipment: [] }), /ARCHIVE_EQUIPMENT_AND_ENTRIES_REQUIRED/);
});

test("l'export exclut le compte administrateur global et le mot de passe en clair", () => {
  const archive = createArchiveSnapshot({
    users: [
      { id: "admin", username: "admin", role: "global_admin", password: "secret" },
      { id: "u1", username: "alice", role: "collaborator", password: "legacy-secret", password_hash: "hash" }
    ],
    equipment: [], entries: []
  });
  assert.deepEqual(archive.users, [{ id: "u1", username: "alice", role: "collaborator", password_hash: "hash" }]);
  assert.equal(archive.schema_version, 4);
  assert.equal(archive.version, "10.01");
});

test("la restauration fusionne l'audit et conserve les compteurs les plus élevés", () => {
  const currentDatabase = {
    audit_events: [{ id: "old-audit" }, { id: "shared-audit", summary: "local" }],
    operation_counters: { "c1::2026-12": 8, "c1::2026-11": 2 },
    reference_counters: { "EQ::c1": 10 }
  };
  const archive = {
    schema_version: 4,
    users: [{ id: "u1", username: "alice" }],
    equipment: [{ id: "eq1", company_id: "c1", code: "EQ-1", name: "Cuve", department: "Production" }],
    entries: [{ id: "op1", company_id: "c1", equipment_id: "eq1", signed_at: "2026-01-01T00:00:00Z" }],
    audit_events: [{ id: "shared-audit", summary: "archive" }, { id: "new-audit" }],
    operation_counters: { "c1::2026-12": 4, "c1::2026-10": 5 },
    reference_counters: { "EQ::c1": 12, "OP::c1": 3 }
  };
  const restored = normalizeArchiveForRestore(archive, { currentDatabase });
  assert.deepEqual(restored.audit_events.map(event => event.id), ["old-audit", "shared-audit", "new-audit"]);
  assert.deepEqual(restored.operation_counters, { "c1::2026-12": 8, "c1::2026-11": 2, "c1::2026-10": 5 });
  assert.deepEqual(restored.reference_counters, { "EQ::c1": 12, "OP::c1": 3 });
  assert.equal(restored.entries[0].realization_signed_at, "2026-01-01T00:00:00Z");
  assert.equal(restored.entries[0].equipment_code, "EQ-1");
});

test("la restauration retire les mots de passe en clair et exige une réinitialisation si hash absent", () => {
  const restored = normalizeArchiveForRestore({
    schema_version: 4,
    users: [{ id: "u1", username: "alice", password: "plaintext" }],
    equipment: [], entries: []
  });
  assert.equal("password" in restored.users[0], false);
  assert.equal(restored.users[0].password_reset_required, true);
});

test("la normalisation ne modifie jamais l'archive source", () => {
  const archive = {
    schema_version: 4, users: [{ id: "u1", username: "alice", password: "secret" }],
    equipment: [{ id: "eq1" }], entries: [{ id: "op1" }]
  };
  const before = structuredClone(archive);
  normalizeArchiveForRestore(archive);
  assert.deepEqual(archive, before);
});

test("refuse explicitement un compte global administrateur dans l'archive", () => {
  assert.throws(() => normalizeArchiveForRestore({
    schema_version: 4,
    users: [{ id: "admin", role: "global_admin" }],
    equipment: [], entries: []
  }), /ARCHIVE_GLOBAL_ADMIN_FORBIDDEN/);
});
