import test from "node:test";
import assert from "node:assert/strict";
import { createElogbookApplication } from "../../src/solutions/elogbook/services/elogbook-application.js";

function fixture() {
  const db = {
    companies: [{ id: "c1", name: "Site A" }],
    structures: [{ id: "s1", company_id: "c1", name: "Production", active: true }],
    equipment: [], entries: [], users: [], settings: {}, audit_events: []
  };
  const calls = { saved: 0, audits: [] };
  const app = createElogbookApplication({
    getDatabase: () => db,
    getCurrentUser: () => ({ id: "admin", role: "global_admin", full_name: "Admin" }),
    getPermissions: () => ({ canSeeEntry: () => true, canVerifyStructure: () => true, sameCompany: () => true }),
    createId: () => "eq-1",
    nextReadableReference: () => "EQ-26-12-00001",
    now: () => "2026-12-20T10:00:00.000Z",
    save: () => calls.saved++,
    audit: (...args) => calls.audits.push(args)
  });
  return { db, app, calls };
}

test("application façade validates and commits an equipment with audit and save", () => {
  const { db, app, calls } = fixture();
  const input = { code: "EQ-01", name: "Cuve", department: "Production", company_id: "c1", equipment_type: "process", status: "Disponible" };
  const result = app.commitEquipment(input);
  assert.equal(result.ok, true);
  assert.equal(db.equipment.length, 1);
  assert.equal(db.equipment[0].structure_id, "s1");
  assert.equal(calls.saved, 1);
  assert.equal(calls.audits.length, 1);
  assert.equal(calls.audits[0][0], "CREATE");
});

test("application façade rejects invalid equipment without side effects", () => {
  const { db, app, calls } = fixture();
  const result = app.commitEquipment({ code: "", name: "", department: "Unknown", company_id: "c1" });
  assert.equal(result.ok, false);
  assert.equal(db.equipment.length, 0);
  assert.equal(calls.saved, 0);
  assert.equal(calls.audits.length, 0);
});

test("application façade exports and validates a complete archive", () => {
  const { db, app } = fixture();
  db.equipment.push({ id: "eq1", code: "EQ-01" });
  const archive = app.exportArchive();
  assert.equal(archive.application, "QUALEXA E-Logbook");
  assert.equal(archive.equipment.length, 1);
  const restored = app.validateRestore(archive);
  assert.equal(restored.ok, true);
  assert.equal(restored.database.equipment[0].id, "eq1");
});

test("application façade reports invalid archives without throwing", () => {
  const { app } = fixture();
  const result = app.validateRestore({ entries: "invalid" });
  assert.equal(result.ok, false);
  assert.equal(result.code, "ARCHIVE_EQUIPMENT_AND_ENTRIES_REQUIRED");
});
