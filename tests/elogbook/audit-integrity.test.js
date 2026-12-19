import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import { webcrypto } from "node:crypto";
import { TextEncoder } from "node:util";

const source = await readFile(new URL("../../js/01-core.js", import.meta.url), "utf8");
const snapshotStart = source.indexOf("function snapshotForAudit(value){");
const snapshotEnd = source.indexOf("\n  window.addEventListener", snapshotStart);
const hashStart = source.indexOf("function auditHashPayload(event){");
const hashEnd = source.indexOf("\n  function hideWorkspaceViews", hashStart);
assert.ok(snapshotStart >= 0 && snapshotEnd > snapshotStart);
assert.ok(hashStart >= 0 && hashEnd > hashStart);

function createContext() {
  const messages = [];
  const sandbox = {
    db: {
      audit_events: [
        { id: "a1", timestamp: "2026-12-19T10:00:00.000Z", summary: "Création" },
        { id: "a2", timestamp: "2026-12-19T11:00:00.000Z", summary: "Signature" }
      ]
    },
    saveDB: () => true,
    crypto: webcrypto,
    TextEncoder,
    window: {},
    toast: message => messages.push(message),
    auditHashQueue: Promise.resolve()
  };
  vm.createContext(sandbox);
  vm.runInContext(source.slice(snapshotStart, snapshotEnd) + "\n" + source.slice(hashStart, hashEnd), sandbox);
  return { sandbox, messages };
}

test("la chaîne SHA-256 est créée et vérifiable", async () => {
  const { sandbox } = createContext();
  assert.equal(await sandbox.rebuildAuditHashChain(), true);
  assert.ok(sandbox.db.audit_events.every(event => event.hash && event.previous_hash));
  assert.equal(await sandbox.verifyAuditIntegrity(), true);
});

test("la vérification détecte une altération d'événement", async () => {
  const { sandbox } = createContext();
  await sandbox.rebuildAuditHashChain();
  sandbox.db.audit_events[0].summary = "Donnée altérée";
  assert.equal(await sandbox.verifyAuditIntegrity(), false);
});

test("le snapshot d'audit retire le binaire des pièces jointes et garde les métadonnées", () => {
  const { sandbox } = createContext();
  const result = sandbox.snapshotForAudit({
    attachment: { id: "file-1", name: "rapport.pdf", size: 123, sha256: "abc", data: "BASE64_SECRET" },
    other: { data: "business-value" }
  });
  const plain = JSON.parse(JSON.stringify(result));
  assert.equal(plain.attachment.data, undefined);
  assert.equal(plain.attachment.sha256, "abc");
  assert.equal(plain.other.data, "business-value");
});
