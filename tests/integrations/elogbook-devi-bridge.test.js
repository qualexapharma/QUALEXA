import test from "node:test";
import assert from "node:assert/strict";
import { hasModuleAccess } from "../../src/core/permissions/module-access.js";
import { buildProductIndex, getProductDeviationLots, createElogbookDeviBridge } from "../../src/integrations/elogbook-devi/bridge.js";

test("DEVI requires explicit module access while legacy E-Logbook access is preserved", () => {
  const user = { id: "u1", active: true };
  assert.equal(hasModuleAccess(user, "elogbook"), true);
  assert.equal(hasModuleAccess(user, "devi"), false);
  assert.equal(hasModuleAccess({ ...user, module_permissions: ["devi:access"] }, "devi"), true);
  assert.equal(hasModuleAccess({ ...user, active: false, module_permissions: ["devi:access"] }, "devi"), false);
});

test("product index groups deviations by company and normalized product name", () => {
  const index = buildProductIndex([
    { id: "d1", companyId: "c1", designation: "Produit A", lots: "L01; L02" },
    { id: "d2", companyId: "c1", product: "produit a", lots: "L02,L03" },
    { id: "d3", companyId: "c2", designation: "Produit A", lots: "L04" },
    { id: "e1", companyId: "c1", designation: "Produit A", lots: "L02", sourceType: "event" }
  ]);
  assert.equal(index.length, 2);
  const c1 = index.find(item => item.companyId === "c1");
  assert.deepEqual(c1.lots.sort(), ["L01", "L02", "L03"]);
  assert.equal(c1.deviationIds.length, 2);
  assert.deepEqual(c1.eventIds, ["e1"]);
});

test("product lot list associates each lot with its deviation numbers", () => {
  const rows = getProductDeviationLots([
    { id: "d1", number: "DEV-001", companyId: "c1", designation: "Produit A", lots: "L01; L02" },
    { id: "d2", number: "DEV-002", companyId: "c1", designation: "Produit A", lots: "L02" }
  ], "c1", "produit a");
  assert.equal(rows.length, 2);
  assert.deepEqual(rows.find(row => row.lot === "L02").deviations.map(x => x.number), ["DEV-001", "DEV-002"]);
});

test("E-Logbook bridge denies access unless both modules are authorized", () => {
  const bridge = createElogbookDeviBridge({
    getDatabase: () => ({ entries: [{ id: "e1", company_id: "c1", product: "Produit A", batch: "L01" }] }),
    getCurrentUser: () => ({ id: "u1", active: true, company_id: "c1", module_permissions: ["elogbook:access"] }),
    canSeeEntry: () => true
  });
  assert.equal(bridge.queryDeviationEvidence({ companyId: "c1", product: "Produit A", lots: ["L01"] }).allowed, false);
});

test("E-Logbook bridge returns only visible, same-company product and lot records with traceability", () => {
  const bridge = createElogbookDeviBridge({
    getDatabase: () => ({
      entries: [
        { id: "e1", company_id: "c1", product: "Produit A", batch: "L01", status: "Vérifié AQ" },
        { id: "e2", company_id: "c1", product: "Produit A", batch: "L02" },
        { id: "e3", company_id: "c2", product: "Produit A", batch: "L01" }
      ],
      audit_events: [{ id: "a1", record_id: "e1", action: "UPDATE", actor_name: "AQ" }],
      operation_events: [{ id: "o1", operation_id: "e1", action: "SIGNED" }]
    }),
    getCurrentUser: () => ({ id: "u1", active: true, company_id: "c1", module_permissions: ["elogbook:access", "devi:access"] }),
    canSeeEntry: entry => entry.id !== "e2"
  });
  const result = bridge.queryDeviationEvidence({ companyId: "c1", product: "Produit A", lots: ["L01", "L02"] });
  assert.equal(result.allowed, true);
  assert.equal(result.entries.length, 1);
  assert.equal(result.entries[0].traceability.length, 2);
});

test("global administrator can query an explicitly selected company without a personal company scope", () => {
  const bridge = createElogbookDeviBridge({
    getDatabase: () => ({ entries: [{ id: "e1", company_id: "c2", product: "Produit B", batch: "L09" }] }),
    getCurrentUser: () => ({ id: "local-admin", role: "global_admin", active: true, company_id: null }),
    canSeeEntry: () => true
  });
  const result = bridge.queryDeviationEvidence({ companyId: "c2", product: "Produit B", lots: ["L09"] });
  assert.equal(result.allowed, true);
  assert.equal(result.entries.length, 1);
});
