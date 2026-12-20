import test from "node:test";
import assert from "node:assert/strict";
import { escapeHtml, formatDate, formatTime, formatDateTime } from "../../src/core/shared-components/formatters.js";
import { createReferenceService } from "../../src/core/document-management/reference-service.js";
import { createLocalDatabase } from "../../src/infrastructure/database/local-database.js";
import { createPermissionService } from "../../src/core/permissions/permission-service.js";
import { createAuditService } from "../../src/core/audit-trail/audit-service.js";
import { getSignatureEligibility } from "../../src/core/signatures/signature-policy.js";

function memoryStorage(seed = {}) {
  const values = new Map(Object.entries(seed));
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, value),
    values
  };
}

test("formatters escape HTML and preserve empty-value placeholders", () => {
  assert.equal(escapeHtml("<script a='x'>&"), "&lt;script a=&#39;x&#39;&gt;&amp;");
  assert.equal(formatDate(null), "—");
  assert.equal(formatTime(""), "—");
  assert.equal(typeof formatDateTime("2026-12-19T10:00:00.000Z"), "string");
});

test("reference service allocates monthly references and readable IDs", () => {
  const db = {
    entries: [{ id: "e1", company_id: "c1", system_entered_at: "2026-12-01T00:00:00Z" }],
    companies: [{ id: "c1", company_ref: "CO-26-12-00001" }],
    structures: [], equipment: [], users: [], registers: [], audit_events: [], operation_events: [],
    operation_counters: {}, reference_counters: {}
  };
  const service = createReferenceService({ getDatabase: () => db, createId: () => "id-test", now: () => new Date("2026-12-19T12:00:00Z") });
  service.assignMissingOperationCodes();
  assert.equal(db.entries[0].operation_code, "26-12-00001");
  assert.equal(service.nextReadableReference("EQ"), "EQ-26-12-00001");
  assert.equal(service.readableIdFor("c1"), "CO-26-12-00001");
});

test("local database adapter reads legacy v2 data and retains business records", () => {
  const legacy = {
    users: [{ id: "u1", username: "alice", role: "collaborator", department: "Utilités" }],
    equipment: [{ id: "eq1", department: "Utilités" }],
    entries: [{ id: "op1", equipment_id: "eq1", status: "En attente de vérification", performed_at: "2026-01-01T08:00:00Z" }],
    companies: [{ id: "c1", name: "Site A" }],
    settings: { cleaning_validity_days: 5 },
    structures: [], registers: [], operation_events: [], audit_events: []
  };
  const storage = memoryStorage({ elogbook_local_gmp_v2: JSON.stringify(legacy) });
  const adapter = createLocalDatabase({
    storage,
    adminSeed: { id: "local-admin", username: "admin", password: "adminadmin", role: "global_admin" },
    departments: ["Production", "Utilité"],
    now: () => new Date("2026-12-19T12:00:00Z")
  });
  const loaded = adapter.load();
  assert.equal(loaded.entries[0].status, "En attente de vérification structure");
  assert.equal(loaded.equipment[0].department, "Utilité");
  assert.equal(loaded.users[0].id, "local-admin");
  assert.equal(loaded.entries[0].id, "op1");
  assert.ok(storage.getItem("elogbook_local_gmp_v3"));
  assert.equal(loaded.db_revision, 1, "load persists one revision like the legacy runtime");
});

test("permission service enforces company and structure scope", () => {
  const database = {
    companies: [{ id: "c1", name: "Site A" }],
    structures: [{ id: "s1", company_id: "c1", name: "Production", active: true }],
    settings: { company_structure: {} }
  };
  let currentUser = { id: "v1", role: "structure_verifier", company_id: "c1", department: "Production", structure_id: "s1" };
  const permissions = createPermissionService({ getDatabase: () => database, getCurrentUser: () => currentUser });
  const entry = { company_id: "c1", structure_id: "s1", department: "Production", status: "En attente de vérification structure", realization_signed_at: "2026-01-01T10:00:00Z", realization_signed_by_id: "u2", verification_exempt: false };
  assert.equal(permissions.canSeeEntry(entry), true);
  assert.equal(permissions.canVerifyStructure(entry), true);
  currentUser = { ...currentUser, company_id: "c2" };
  assert.equal(permissions.canSeeEntry(entry), false);
  assert.equal(permissions.canVerifyStructure(entry), false);
});

test("audit service creates a traceable event with actor and readable reference", () => {
  const database = { entries: [], equipment: [], users: [], audit_events: [] };
  let saved = false;
  const audit = createAuditService({
    getDatabase: () => database,
    getCurrentUser: () => ({ id: "u1", full_name: "QA User", role: "quality_assurance", company_id: "c1", department: "Production" }),
    createId: () => "audit-id",
    nextReadableReference: () => "AT-26-12-00001",
    save: () => { saved = true; }
  });
  audit("CREATE", "equipment", "eq1", "Création équipement");
  assert.equal(database.audit_events[0].actor_id, "u1");
  assert.equal(database.audit_events[0].audit_ref, "AT-26-12-00001");
  assert.equal(saved, true);
});

test("signature policy blocks missing identity and allows eligible realization", () => {
  const entry = { workflow_stage: "realization", created_by_id: "u1", status: "Brouillon" };
  const permissions = { canVerifyStructure: () => false, canSeeEntry: () => false };
  assert.equal(getSignatureEligibility(entry, null, permissions).allowed, false);
  assert.deepEqual(getSignatureEligibility(entry, { id: "u1" }, permissions), { allowed: true, stage: "realization", reason: "" });
});


test("local database adapter migrates cleaning settings to the legacy target shape", () => {
  const storage = memoryStorage({
    elogbook_local_gmp_v3: JSON.stringify({
      users: [], equipment: [], entries: [], audit_events: [],
      companies: [{ id: "c1", name: "Site A" }],
      settings: { cleaning_validity_days: 5, company_structure: {} }
    })
  });
  const adapter = createLocalDatabase({
    storage,
    adminSeed: { id: "local-admin", username: "admin", role: "global_admin" },
    departments: ["Production", "Contrôle qualité"],
    now: () => new Date("2026-12-20T08:00:00Z")
  });
  const loaded = adapter.load();

  assert.deepEqual(loaded.settings.company_structure, {
    "c1::Production": { cleaning_max_days: 5 },
    "c1::Contrôle qualité": { cleaning_max_days: 5 }
  });
  assert.equal(Object.hasOwn(loaded.settings, "cleaning_validity_days"), false);
  assert.equal(loaded.db_revision, 1);
});

test("local database adapter converts legacy per-structure cleaning setting names", () => {
  const storage = memoryStorage({
    elogbook_local_gmp_v3: JSON.stringify({
      settings: { company_structure: { "c1::Production": { cleaning_validity_days: "12" } } }
    })
  });
  const adapter = createLocalDatabase({
    storage,
    adminSeed: { id: "local-admin", username: "admin", role: "global_admin" },
    departments: ["Production"]
  });
  const loaded = adapter.load();
  assert.deepEqual(loaded.settings.company_structure["c1::Production"], { cleaning_max_days: 12 });
});

test("local database save increments revision and restores data after storage failure", () => {
  let failWrites = false;
  const storage = {
    value: null,
    getItem() { return this.value; },
    setItem(key, value) {
      if (failWrites) throw new Error("quota exceeded");
      this.value = value;
    }
  };
  const notices = [];
  const adapter = createLocalDatabase({
    storage,
    adminSeed: { id: "local-admin", username: "admin", role: "global_admin" },
    saveNotice: error => notices.push(error.message)
  });
  const data = adapter.load();
  assert.equal(data.db_revision, 1);
  data.settings.example = "before";
  assert.equal(adapter.save(data), true);
  assert.equal(data.db_revision, 2);

  data.settings.example = "uncommitted";
  failWrites = true;
  assert.equal(adapter.save(data), false);
  assert.equal(data.db_revision, 2);
  assert.equal(data.settings.example, "before");
  assert.deepEqual(notices, ["quota exceeded"]);
});

test("audit service derives company and structure from the audited record and snapshots attachments", () => {
  const database = {
    entries: [{ id: "op1", company_id: "c1", department: "Production", operation_code: "26-12-00001" }],
    equipment: [], users: [], audit_events: []
  };
  const audit = createAuditService({
    getDatabase: () => database,
    getCurrentUser: () => ({ id: "u1", full_name: "QA User", role: "quality_assurance", company_id: "c1" }),
    createId: () => "audit-2",
    nextReadableReference: () => "AT-2",
    snapshotForAudit: value => value && typeof value === "object"
      ? { attachment: { name: value.attachment?.name || "", sha256: value.attachment?.sha256 || null } }
      : value,
    save: () => true
  });
  const saved = audit("UPDATE", "entries", "op1", "Mise à jour", null, {
    attachment: { name: "preuve.pdf", size: 1024, sha256: "abc" }
  });
  assert.equal(saved, true);
  assert.equal(database.audit_events[0].company_id, "c1");
  assert.equal(database.audit_events[0].department, "Production");
  assert.equal(database.audit_events[0].operation_id, "26-12-00001");
  assert.deepEqual(database.audit_events[0].new_value, {
    attachment: { name: "preuve.pdf", sha256: "abc" }
  });
});

test("audit service supports explicit actor attribution and propagates failed persistence", () => {
  const database = { entries: [], equipment: [], users: [], audit_events: [] };
  const audit = createAuditService({
    getDatabase: () => database,
    getCurrentUser: () => ({ id: "admin", full_name: "Admin", role: "global_admin" }),
    createId: () => "audit-3",
    nextReadableReference: () => "AT-3",
    save: () => false
  });
  const saved = audit("SYSTEM_ACTION", "settings", "c1::Production", "Action système", null, null, "", {
    id: "system", full_name: "Service automatisé"
  });
  assert.equal(saved, false);
  assert.equal(database.audit_events[0].actor_id, "system");
  assert.equal(database.audit_events[0].actor_name, "Service automatisé");
  assert.equal(database.audit_events[0].company_id, "c1");
  assert.equal(database.audit_events[0].department, "Production");
});

test("local database adapter never overwrites an unreadable legacy backup", () => {
  const corrupted = "{not-valid-json";
  const storage = memoryStorage({ elogbook_local_gmp_v3: corrupted });
  const adapter = createLocalDatabase({
    storage,
    adminSeed: { id: "local-admin", username: "admin", role: "global_admin" }
  });

  const loaded = adapter.load();
  assert.equal(loaded.users[0].id, "local-admin");
  assert.equal(adapter.getLastLoadError().code, "DATABASE_JSON_INVALID");
  assert.equal(storage.getItem("elogbook_local_gmp_v3"), corrupted);
  assert.equal(storage.getItem("elogbook_local_gmp_v2"), null);
});
