import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("../../src/solutions/devi/devi-app.js", import.meta.url), "utf8");

test("Q-DEVI renders the return control required by its mount handler", () => {
  assert.match(source, /data-back/);
  assert.match(source, /root\.querySelector\("\[data-back\]"\)\.onclick/);
});

test("Q-DEVI exposes a documented mount entry point", () => {
  assert.match(source, /\/\/ Monte Q-DEVI[\s\S]{0,180}export function mountDevi\(root\)/);
});
