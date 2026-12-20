import test from "node:test";
import assert from "node:assert/strict";
import { LEGACY_RUNTIME_SCRIPTS, loadClassicScript, loadLegacyRuntime } from "../../src/infrastructure/legacy/legacy-runtime.js";

test("legacy adapter preserves the exact historical index.html script order", async () => {
  const expected = [
    "js/01-core.js", "js/02-landing.js", "js/03-supplementary-registers.js",
    "js/04-app-dashboard-equipment.js", "js/05-audit.js", "js/06-operations-workflow.js",
    "js/07-exports-settings.js", "js/08-authentication.js",
    "js/09-users-permissions.js", "js/10-csv-import.js"
  ];
  const loaded = await loadLegacyRuntime({ load: async src => src });
  assert.deepEqual(LEGACY_RUNTIME_SCRIPTS, expected);
  assert.deepEqual(loaded, expected);
  assert.equal(new Set(loaded).size, loaded.length);
});

test("legacy adapter awaits each script before loading the next", async () => {
  const events = [];
  await loadLegacyRuntime({ scripts: ["a.js", "b.js", "c.js"], load: async src => { events.push("start:" + src); await Promise.resolve(); events.push("end:" + src); } });
  assert.deepEqual(events, ["start:a.js","end:a.js","start:b.js","end:b.js","start:c.js","end:c.js"]);
});

test("legacy adapter rejects when a script fails to load", async () => {
  await assert.rejects(loadLegacyRuntime({ scripts: ["a.js", "broken.js", "c.js"], load: async src => { if (src === "broken.js") throw new Error("load failed"); } }), /load failed/);
});

test("classic script loader appends a non-async script and resolves on load", async () => {
  let appended;
  let handler;
  const fakeDocument = {
    baseURI: "https://example.test/app/",
    createElement: tag => { assert.equal(tag, "script"); return { set src(value) { this._src=value; }, get src(){return this._src;}, async: true, set onload(fn){handler=fn;}, set onerror(fn){this._onerror=fn;} }; },
    body: { append: script => { appended=script; } }
  };
  const pending = loadClassicScript("js/01-core.js", { documentRef: fakeDocument });
  assert.equal(appended.async, false);
  assert.equal(appended.src, "https://example.test/app/js/01-core.js");
  handler();
  assert.equal(await pending, "js/01-core.js");
});
