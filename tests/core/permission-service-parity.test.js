import test from "node:test";
import assert from "node:assert/strict";
import { createPermissionService } from "../../src/core/permissions/permission-service.js";

function fixture(currentUser) {
  const database = {
    companies: [{ id: "c1", name: "Site A" }],
    structures: [
      { id: "s1", company_id: "c1", name: "Production", active: true },
      { id: "s2", company_id: "c1", name: "Maintenance", active: true }
    ],
    settings: { company_structure: { "c1::Production": { cleaning_max_days: 7 } } }
  };
  return createPermissionService({
    getDatabase: () => database,
    getCurrentUser: () => currentUser,
    getMode: () => "local"
  });
}

test("permission service applies structure scope before department fallback", () => {
  const service = fixture({ id: "u1", role: "collaborator", company_id: "c1", department: "Production", structure_id: "s1" });
  assert.equal(service.canSeeDepartment("Maintenance", "c1", "s2"), false);
  assert.equal(service.canSeeDepartment("Production", "c1", "s1"), true);
  assert.equal(service.canSeeDepartment("Production", "c1", null), true);
});

test("permission service excludes logically deleted equipment and entries", () => {
  const service = fixture({ id: "u1", role: "global_admin", company_id: "c1" });
  assert.equal(service.canSeeEquipment({ id: "eq1", deleted: true, company_id: "c1" }), false);
  assert.equal(service.canSeeEntry({ id: "op1", deleted: true, company_id: "c1", department: "Production" }), false);
  assert.equal(service.canSeeEquipment({ id: "eq2", deleted: false, company_id: "c1" }), true);
});

test("structure verifier can verify matching structure with legacy department fallback", () => {
  const service = fixture({
    id: "verifier", role: "structure_verifier", company_id: "c1",
    department: "Production", structure_id: "s1"
  });
  const entry = {
    company_id: "c1", department: "Production legacy label", structure_id: "s1",
    status: "En attente de vérification structure",
    realization_signed_at: "2026-12-20T08:00:00Z",
    realization_signed_by_id: "operator-1"
  };
  assert.equal(service.canVerifyStructure(entry), true);
  assert.equal(service.canVerifyStructure({ ...entry, verified_at: "2026-12-20T08:10:00Z" }), false);
});

test("cleaning days follows the legacy zero default", () => {
  const service = fixture({ id: "admin", role: "global_admin" });
  assert.equal(service.cleaningDays("c1", "Production"), 7);
  assert.equal(service.cleaningDays("c1", "Maintenance"), 0);
});

test("permission service keeps role and company management rules", () => {
  const service = fixture({ id: "moderator", role: "structure_moderator", company_id: "c1" });
  assert.equal(service.canManageUsers(), true);
  assert.equal(service.canManageScopedUser({ company_id: "c1", role: "collaborator" }), true);
  assert.equal(service.canManageScopedUser({ company_id: "c1", role: "global_admin" }), false);
  assert.equal(service.roleLabel({ role: "structure_moderator", company_id: "c1" }), "Modérateur entreprise – Site A");
});
