import test from "node:test";
import assert from "node:assert/strict";
import { hasModuleAccess } from "./module-access.js";

test("QUALEXA Q-ACADEMIE exige une habilitation explicite pour un compte standard", () => {
  assert.equal(hasModuleAccess({ id: "user-1", active: true, module_permissions: [] }, "qa-academy"), false);
  assert.equal(hasModuleAccess({ id: "user-1", active: true, module_permissions: ["qa-academy:access"] }, "qa-academy"), true);
  assert.equal(hasModuleAccess({ id: "user-1", active: true, module_permissions: ["qa-academy"] }, "qa-academy"), true);
});

test("les administrateurs globaux conservent l'accès aux modules", () => {
  assert.equal(hasModuleAccess({ id: "admin-1", role: "global_admin", roles: ["collaborator"] }, "qa-academy"), true);
  assert.equal(hasModuleAccess({ id: "local-admin", active: true }, "qa-academy"), true);
});

test("un compte inactif ou un module inconnu est refusé", () => {
  assert.equal(hasModuleAccess({ id: "user-1", active: false, module_permissions: ["qa-academy:access"] }, "qa-academy"), false);
  assert.equal(hasModuleAccess({ id: "user-1", active: true, module_permissions: ["qa-academy:access"] }, "unknown"), false);
});

test("les anciens comptes conservent le comportement historique Q-Logbook", () => {
  assert.equal(hasModuleAccess({ id: "legacy-user", active: true }, "elogbook"), true);
  assert.equal(hasModuleAccess({ id: "legacy-user", active: true }, "devi"), false);
});
