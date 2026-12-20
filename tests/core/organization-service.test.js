import test from "node:test";
import assert from "node:assert/strict";
import { createOrganizationService } from "../../src/core/companies/organization-service.js";

function setup() {
  const database = {
    companies: [{ id: "c1", name: "Site existant" }],
    structures: [],
    users: [],
    equipment: [],
    entries: [],
    settings: { company_structure: {} }
  };
  let id = 0;
  let ref = 0;
  const service = createOrganizationService({
    getDatabase: () => database,
    createId: () => "new-" + (++id),
    nextReadableReference: prefix => prefix + "-REF-" + (++ref),
    departments: ["Production", "Maintenance"],
    now: () => new Date("2026-12-20T08:00:00.000Z")
  });
  return { database, service };
}

test("organization service creates a company with its default structures and settings", () => {
  const { database, service } = setup();
  const result = service.createCompany(" Site B ");
  assert.equal(result.ok, true);
  assert.equal(result.company.name, "Site B");
  assert.equal(result.structures.length, 2);
  assert.equal(database.companies.length, 2);
  assert.equal(database.structures[0].company_id, result.company.id);
  assert.deepEqual(database.settings.company_structure[result.company.id + "::Production"], {
    cleaning_validity_days: 7, cleaning_max_days: 7, cleaning_max_lots: 0
  });
});

test("organization service rejects empty and duplicate company names", () => {
  const { service } = setup();
  assert.equal(service.createCompany("  ").reason, "name_required");
  assert.equal(service.createCompany(" site EXISTANT ").reason, "duplicate_company");
});

test("organization service creates structures only inside the manager scope", () => {
  const { database, service } = setup();
  assert.equal(service.createStructure({ companyId: "c1", name: "Production", isManager: false }).reason, "forbidden");
  database.companies.push({ id: "c2", name: "Site hors périmètre" });
  assert.equal(service.createStructure({ companyId: "c2", name: "Production", isManager: true, isModerator: true, currentCompanyId: "c1" }).reason, "company_scope");
  const result = service.createStructure({ companyId: "c1", name: "Conditionnement", isManager: true, isModerator: false });
  assert.equal(result.ok, true);
  assert.equal(result.structure.created_at, "2026-12-20T08:00:00.000Z");
  assert.equal(database.settings.company_structure["c1::Conditionnement"].cleaning_max_days, 7);
  assert.equal(service.createStructure({ companyId: "c1", name: "conditionnement", isManager: true }).reason, "duplicate_structure");
});

test("organization service prevents disabling structures still in use", () => {
  const { database, service } = setup();
  database.structures.push({ id: "s1", company_id: "c1", name: "Production", active: true });
  database.users.push({ id: "u1", structure_id: "s1", active: true });
  assert.equal(service.toggleStructure("s1", { isManager: true }).reason, "structure_in_use");
  database.users[0].active = false;
  assert.deepEqual(service.toggleStructure("s1", { isManager: true }), {
    ok: true, structure: database.structures[0], active: false
  });
  assert.equal(service.toggleStructure("missing", { isManager: true }).reason, "not_found");
});

test("organization service initializes optional collections and settings without losing existing data", () => {
  const database = { companies: [{ id: "c1", name: "Site A" }], structures: [{ id: "s1", company_id: "c1", name: "Prod" }] };
  const service = createOrganizationService({
    getDatabase: () => database, createId: () => "s2",
    nextReadableReference: prefix => prefix + "-2", departments: ["Prod"]
  });
  const result = service.createStructure({ companyId: "c1", name: "Maintenance", isManager: true });
  assert.equal(result.ok, true);
  assert.equal(database.structures.length, 2);
  assert.deepEqual(database.settings.company_structure["c1::Maintenance"], {
    cleaning_validity_days: 7, cleaning_max_days: 7, cleaning_max_lots: 0
  });
  assert.deepEqual(database.users, []);
  assert.deepEqual(database.equipment, []);
  assert.deepEqual(database.entries, []);
});

test("organization service refuses to create a structure for an unknown company", () => {
  const { service } = setup();
  assert.equal(service.createStructure({ companyId: "missing", name: "Production", isManager: true }).reason, "company_not_found");
});

test("organization service keeps existing data unchanged when a structure cannot be disabled", () => {
  const { database, service } = setup();
  database.structures.push({ id: "s2", company_id: "c1", name: "Maintenance", active: true });
  database.entries.push({ id: "entry-1", structure_id: "s2" });
  const result = service.toggleStructure("s2", { isManager: true });
  assert.equal(result.reason, "structure_in_use");
  assert.equal(database.structures.at(-1).active, true);
});

test("organization service enforces moderator company scope when toggling", () => {
  const { database, service } = setup();
  database.structures.push({ id: "s3", company_id: "c1", name: "Maintenance", active: false });
  assert.equal(service.toggleStructure("s3", {
    isManager: true, isModerator: true, currentCompanyId: "c2"
  }).reason, "company_scope");
  assert.equal(database.structures.at(-1).active, false);
});
