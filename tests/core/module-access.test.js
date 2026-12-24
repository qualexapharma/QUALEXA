import test from "node:test";
import assert from "node:assert/strict";
import { hasModuleAccess, QUALEXA_MODULES } from "../../src/core/permissions/module-access.js";

test("Q-INSPECT est déclaré parmi les modules contrôlés par CORE", () => {
  assert.ok(QUALEXA_MODULES.includes("inspect"));
});

test("un administrateur global accède à Q-INSPECT", () => {
  assert.equal(hasModuleAccess({ id: "admin-1", roles: ["global_admin"], active: true }, "inspect"), true);
});

test("le compte administrateur local de développement accède à Q-INSPECT", () => {
  assert.equal(hasModuleAccess({ id: "local-admin", role: "collaborator", active: true }, "inspect"), true);
});

test("un utilisateur sans habilitation ne peut pas ouvrir Q-INSPECT", () => {
  assert.equal(hasModuleAccess({ id: "user-1", roles: ["collaborator"], active: true }, "inspect"), false);
});

test("une habilitation Q-INSPECT explicite est reconnue", () => {
  assert.equal(hasModuleAccess({ id: "user-2", moduleAccess: ["inspect:access"], active: true }, "inspect"), true);
});
