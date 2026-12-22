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

test("les sept identifiants CORE sont reconnus depuis le format PostgreSQL moduleAccess", () => {
  for (const moduleId of ["devi", "capa", "riski", "clean", "qa-academy", "network"]) {
    assert.equal(hasModuleAccess({ id: "user-2", active: true, moduleAccess: [moduleId] }, moduleId), true, moduleId);
    assert.equal(hasModuleAccess({ id: "user-2", active: true, moduleAccess: [] }, moduleId), false, moduleId);
  }
});

test("les permissions historiques suffixées :access restent compatibles pour les sept modules", () => {
  for (const moduleId of ["devi", "capa", "riski", "clean", "qa-academy", "network"]) {
    assert.equal(hasModuleAccess({ id: "user-3", active: true, module_permissions: [moduleId + ":access"] }, moduleId), true, moduleId);
  }
});
