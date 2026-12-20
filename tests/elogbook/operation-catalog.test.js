import test from "node:test";
import assert from "node:assert/strict";
import { DEPARTMENTS, USER_DEPARTMENTS, OPERATION_DOMAINS, TYPES, operationDomainsForStructure } from "../../src/solutions/elogbook/services/operation-catalog.js";

test("operation catalog preserves the department vocabulary and exposes the updated operation domain", () => {
  assert.deepEqual(DEPARTMENTS, ["Production", "Maintenance", "Contrôle qualité", "Métrologie", "Utilité", "Gestion de stock"]);
  assert.deepEqual(USER_DEPARTMENTS, [...DEPARTMENTS, "Assurance qualité"]);
  assert.equal(OPERATION_DOMAINS.length, 8);
  assert.equal(TYPES.length, new Set(TYPES).size);
  assert.ok(TYPES.includes("Nettoyage équipement"));
  assert.ok(OPERATION_DOMAINS.some(domain => domain.name === "Autres opérations"));
  assert.ok(!OPERATION_DOMAINS.some(domain => domain.name === "Autres opérations historiques"));
  assert.ok(!TYPES.includes("Line Clearance"));
});

test("operation domains are filtered by structure without mutating the source catalog", () => {
  const before = structuredClone(OPERATION_DOMAINS);
  const production = operationDomainsForStructure("Production");
  assert.ok(production.length > 0);
  assert.ok(production.every(domain => domain.types.length > 0));
  assert.ok(production.every(domain => domain.types.every(type => type.structures.includes("Production"))));
  assert.deepEqual(OPERATION_DOMAINS, before);
  assert.deepEqual(operationDomainsForStructure("Structure inconnue"), []);
});
