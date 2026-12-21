import test from "node:test";
import assert from "node:assert/strict";
import { createCoreAdminServices } from "../../src/core/admin/admin-service.js";

const methodNames = [
  "listAccounts", "createAccount", "updateAccount", "setAccountStatus",
  "listOrganizations", "createOrganization", "updateOrganization",
  "listStructures", "createStructure", "setStructureStatus",
  "listRoles", "assignModuleAccess", "getAccountAudit"
];
function fixture(role = "global_admin") {
  const calls = [];
  const repository = Object.fromEntries(methodNames.map(name => [name, async args => { calls.push({ name, args }); return { ok: true }; }]));
  const services = createCoreAdminServices({ repository, getContext: () => ({ user: { id: "admin-1", roles: [role] } }) });
  return { services, calls };
}
const validAccount = {
  firstName: "Amina", lastName: "Test", username: "amina.test", email: "amina@example.com",
  companyId: "co-1", structureId: "str-1", roles: ["collaborator", "quality_assurance"],
  moduleAccess: ["elogbook", "qa-academy"]
};

test("repository contract must be complete", () => {
  assert.throws(() => createCoreAdminServices({ repository: {} }), /CORE_ADMIN_REPOSITORY_INCOMPLETE/);
});

test("only a global administrator can call the administration service", async () => {
  const { services } = fixture("structure_moderator");
  await assert.rejects(() => services.accounts.list(), /CORE_GLOBAL_ADMIN_REQUIRED/);
});

test("account creation derives actor from CORE and excludes client identity ids", async () => {
  const { services, calls } = fixture();
  await services.accounts.create(validAccount);
  assert.equal(calls[0].args.actorId, "admin-1");
  assert.equal(calls[0].args.account.email, "amina@example.com");
  await assert.rejects(() => services.accounts.create({ ...validAccount, id: "forged-id" }), /CORE_ADMIN_ID_MUST_BE_SERVER_GENERATED/);
});

test("unknown roles and modules are rejected before repository calls", async () => {
  const { services, calls } = fixture();
  await assert.rejects(() => services.accounts.create({ ...validAccount, roles: ["global_admin"] }), /CORE_ADMIN_ROLE_INVALID/);
  await assert.rejects(() => services.accounts.create({ ...validAccount, moduleAccess: ["unknown"] }), /CORE_ADMIN_MODULE_INVALID/);
  assert.equal(calls.length, 0);
});

test("global administrator cannot suspend or edit their own account", async () => {
  const { services } = fixture();
  await assert.rejects(() => services.accounts.setStatus("admin-1", "suspended", "Départ"), /CORE_ADMIN_SELF_STATUS_CHANGE_FORBIDDEN/);
  await assert.rejects(() => services.accounts.update("admin-1", validAccount), /CORE_ADMIN_ACCOUNT_TARGET_INVALID/);
});

test("status change requires an explicit reason", async () => {
  const { services } = fixture();
  await assert.rejects(() => services.accounts.setStatus("user-1", "disabled", "non"), /CORE_ADMIN_STATUS_REASON_REQUIRED/);
});

test("organization and structure writes are normalized", async () => {
  const { services, calls } = fixture();
  await services.organizations.create({ name: "Laboratoires QX", country: "Algérie" });
  await services.structures.create({ companyId: "co-1", name: "Assurance qualité" });
  assert.equal(calls[0].args.organization.name, "Laboratoires QX");
  assert.deepEqual(calls[1].args.structure, { companyId: "co-1", name: "Assurance qualité" });
});

test("module access assignment is explicit, audited and cannot target the current admin", async () => {
  const { services, calls } = fixture();
  await assert.rejects(() => services.access.assignModules("admin-1", ["network"], "Correction"), /CORE_ADMIN_MODULE_ACCESS_INVALID/);
  await services.access.assignModules("user-2", ["network", "qa-academy"], "Accès approuvé");
  assert.deepEqual(calls[0].args.modules, ["network", "qa-academy"]);
  assert.equal(calls[0].args.actorId, "admin-1");
});

test("pagination is bounded", async () => {
  const { services } = fixture();
  await assert.rejects(() => services.accounts.list({}, { page: 1, pageSize: 1000 }), /CORE_ADMIN_PAGINATION_INVALID/);
});
