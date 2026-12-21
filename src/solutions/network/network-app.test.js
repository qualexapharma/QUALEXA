/**
 * Tests unitaires du socle NETWORK et de son adaptateur CORE.
 * Les scénarios serveur restent couverts lorsque les API persistantes seront disponibles.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mountNetwork, NETWORK_VERSION } from "./network-app.js";
import { createNetworkCoreAdapter } from "./network-core-adapter.js";

test("NETWORK expose la version fonctionnelle 2.0.1", () => {
  assert.equal(NETWORK_VERSION, "2.0.1");
});

test("NETWORK refuse un conteneur DOM invalide", () => {
  assert.throws(() => mountNetwork(null), {
    name: "TypeError",
    message: "QUALEXA NETWORK nécessite un conteneur DOM valide."
  });
});

test("CORE adapter exige une identité fournie par CORE", () => {
  const core = createNetworkCoreAdapter({ getContext: () => null });
  assert.throws(() => core.getExecutionContext(), { message: "CORE_IDENTITY_CONTEXT_REQUIRED" });
});

test("CORE adapter filtre les notifications sur l'identité authentifiée", () => {
  const core = createNetworkCoreAdapter({
    getContext: () => ({ user: { id: "user-1" } }),
    notifications: {
      listNotifications: () => [
        { id: "n1", userId: "user-1", title: "Visible" },
        { id: "n2", userId: "user-2", title: "Privée" }
      ]
    }
  });
  assert.deepEqual(core.getNotifications().map(item => item.id), ["n1"]);
});

test("CORE adapter marque une notification pour l'utilisateur courant", () => {
  const calls = [];
  const core = createNetworkCoreAdapter({
    getContext: () => ({ user: { id: "user-1" } }),
    notifications: {
      listNotifications: () => [{ id: "n1", userId: "user-1", readAt: null }],
      markNotificationRead: (id, userId) => {
        calls.push({ id, userId });
        return { id, userId, readAt: "2026-12-21T00:00:00.000Z" };
      }
    }
  });
  assert.equal(core.markAllNotificationsAsRead(), 1);
  assert.deepEqual(calls, [{ id: "n1", userId: "user-1" }]);
});

test("CORE adapter ne simule pas CONNECT lorsque le service est absent", () => {
  const core = createNetworkCoreAdapter({ getContext: () => ({ user: { id: "user-1" } }) });
  assert.equal(core.openConnect(), false);
});
