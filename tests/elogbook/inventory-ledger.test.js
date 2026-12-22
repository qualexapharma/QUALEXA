import test from "node:test";
import assert from "node:assert/strict";
import { calculateInventoryBalances, validateInventoryMovement } from "../../src/solutions/elogbook/services/inventory-ledger.js";

const item = { inventory_kind: "reagent", company_id: "c1", structure_id: "s1", article_designation: "Éthanol", article_reference: "LOT-01", article_unit: "L" };
const movement = (type, quantity, date, status = "Vérifiée AQ") => ({
  ...item, movement_type: type, movement_quantity: quantity, operation_start_at: date, status
});

test("rejoue les mouvements du plus ancien au plus récent même si la liste est inversée", () => {
  const entries = [
    movement("Consommation", 2, "2026-01-03"),
    movement("Réception", 10, "2026-01-01"),
    movement("Consommation", 1, "2026-01-02")
  ];
  assert.deepEqual(calculateInventoryBalances("reagent", item, entries), { available: 7, quarantined: 0 });
});

test("sépare le stock disponible du stock mis en quarantaine puis libéré", () => {
  const entries = [
    movement("Libération", 2, "2026-01-03"),
    movement("Mise en quarantaine", 4, "2026-01-02"),
    movement("Réception", 10, "2026-01-01")
  ];
  assert.deepEqual(calculateInventoryBalances("reagent", item, entries), { available: 8, quarantined: 2 });
});

test("ignore les déclarations non vérifiées et isole entreprise, structure, lot et unité", () => {
  const entries = [
    movement("Réception", 10, "2026-01-01", "Brouillon"),
    movement("Réception", 5, "2026-01-02"),
    { ...movement("Réception", 20, "2026-01-03"), company_id: "c2" }
  ];
  assert.deepEqual(calculateInventoryBalances("reagent", item, entries), { available: 5, quarantined: 0 });
});

test("un inventaire remet à jour le disponible sans effacer le stock en quarantaine", () => {
  const entries = [
    movement("Réception", 10, "2026-01-01"),
    movement("Mise en quarantaine", 3, "2026-01-02"),
    movement("Inventaire", 6, "2026-01-03")
  ];
  assert.deepEqual(calculateInventoryBalances("reagent", item, entries), { available: 6, quarantined: 3 });
});

test("refuse une sortie supérieure au disponible et une libération supérieure au quarantiné", () => {
  assert.deepEqual(validateInventoryMovement("reagent", "Consommation", 6, { available: 5, quarantined: 2 }), { valid: false, code: "INSUFFICIENT_AVAILABLE_STOCK" });
  assert.deepEqual(validateInventoryMovement("reagent", "Libération", 3, { available: 5, quarantined: 2 }), { valid: false, code: "INSUFFICIENT_QUARANTINED_STOCK" });
  assert.deepEqual(validateInventoryMovement("reagent", "Mise en quarantaine", 2, { available: 5, quarantined: 0 }), { valid: true, code: "OK" });
});

test("refuse les quantités nulles, négatives ou les mouvements inconnus", () => {
  assert.equal(validateInventoryMovement("reagent", "Réception", 0, {}).code, "INVALID_QUANTITY");
  assert.equal(validateInventoryMovement("reagent", "Mystère", 1, {}).code, "UNKNOWN_MOVEMENT_TYPE");
});
