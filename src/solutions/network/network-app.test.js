/**
 * Tests unitaires minimaux du socle QUALEXA NETWORK.
 * Les tests métier complets seront ajoutés avec les services API persistants.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mountNetwork, NETWORK_VERSION } from "./network-app.js";

test("NETWORK expose la version fonctionnelle 2.0.0", () => {
  assert.equal(NETWORK_VERSION, "2.0.0");
});

test("NETWORK refuse un conteneur DOM invalide", () => {
  assert.throws(() => mountNetwork(null), {
    name: "TypeError",
    message: "QUALEXA NETWORK nécessite un conteneur DOM valide."
  });
});
