import test from "node:test";
import assert from "node:assert/strict";
import { createLocalJsonStore } from "../../src/infrastructure/storage/local-json-store.js";

function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.has(key) ? data.get(key) : null, setItem: (key, value) => data.set(key, value) };
}

test("local store writes and reads versioned data", () => {
  const store = createLocalJsonStore({ storage: memoryStorage(), key: "test", schemaVersion: 2 });
  assert.deepEqual(store.read(), { ok: true, value: null, revision: 0, schemaVersion: 2 });
  assert.deepEqual(store.write({ name: "A" }, { expectedRevision: 0 }), { ok: true, revision: 1 });
  assert.equal(store.read().value.name, "A");
  assert.equal(store.read().revision, 1);
});

test("local store rejects stale writes", () => {
  const store = createLocalJsonStore({ storage: memoryStorage(), key: "test" });
  store.write("first");
  const result = store.write("stale", { expectedRevision: 0 });
  assert.equal(result.ok, false);
  assert.equal(result.error.code, "STORE_CONFLICT");
  assert.equal(store.read().value, "first");
});

test("local store preserves malformed data and reports error", () => {
  const storage = memoryStorage();
  storage.setItem("test", "{bad");
  const store = createLocalJsonStore({ storage, key: "test" });
  assert.equal(store.read().error.code, "STORE_JSON_INVALID");
  assert.equal(store.write("replacement").ok, false);
  assert.equal(storage.getItem("test"), "{bad");
});
