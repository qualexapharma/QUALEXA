import test from "node:test";
import assert from "node:assert/strict";
import { SOLUTIONS, getSolutionById, getAvailableSolutions } from "../../src/portal/applications/solution-registry.js";

test("le catalogue contient les solutions QUALEXA déclarées", () => {
  assert.deepEqual(SOLUTIONS.map(item => item.id), ["elogbook", "devi", "capa", "riski", "qa-academy", "clean", "inspect"]);
});

test("chaque solution possède une identité et un statut explicites", () => {
  for (const item of SOLUTIONS) {
    assert.ok(item.name);
    assert.ok(item.code);
    assert.ok(item.description);
    assert.ok(["legacy-active", "active", "planned"].includes(item.status));
  }
});

test("la recherche retourne une solution ou null", () => {
  assert.equal(getSolutionById("devi").name, "QUALEXA DEVI");
  assert.equal(getSolutionById("unknown"), null);
});

test("le catalogue n'active pas les modules encore planifiés", () => {
  assert.deepEqual(getAvailableSolutions().map(item => item.id), ["elogbook", "devi", "qa-academy", "inspect"]);
});
