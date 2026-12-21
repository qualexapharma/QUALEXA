import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("le portail ne charge pas DEVI statiquement", async () => {
  const main = await read("../../src/main.js");
  assert.doesNotMatch(main, /^import\s+.*devi-app\.js/m);
  assert.match(main, /await import\("\.\/solutions\/devi\/devi-app\.js(?:\?[^"]*)?"\)/);
});

test("l'échec de chargement de DEVI est isolé du portail", async () => {
  const main = await read("../../src/main.js");
  const deviBranch = main.slice(main.indexOf('if (id === "devi")'), main.indexOf("const module = modules.find"));
  assert.match(deviBranch, /try\s*\{/);
  assert.match(deviBranch, /catch\s*\(error\)/);
  assert.match(deviBranch, /Le portail et les autres modules restent disponibles/);
});

test("le runtime historique conserve le chargement de l'authentification", async () => {
  const runtime = await read("../../src/infrastructure/legacy/legacy-runtime.js");
  assert.match(runtime, /"js\/08-authentication\.js"/);
  assert.match(runtime, /await load\(src\)/);
});

test("les boutons d'ouverture de connexion restent gérés par le script d'authentification", async () => {
  const auth = await read("../../js/08-authentication.js");
  assert.match(auth, /\[data-open-login\]/);
  assert.match(auth, /showLogin\(" "\)|showLogin\(" "\)|showLogin\(""/);
});

test("DEVI conserve son rendu de complément et de détail", async () => {
  const source = await read("../../src/solutions/devi/devi-app.js");
  assert.match(source, /function completeIncidentRequest\s*\(/);
  assert.match(source, /function detail\s*\(/);
  assert.match(source, /dv-containment-form/);
});

test("les fonctions de signature métier ne sont pas déclarées deux fois", async () => {
  const source = await read("../../js/03-supplementary-registers.js");
  assert.equal((source.match(/function signBusinessEvent\s*\(/g) || []).length, 1);
});

test("QA ACADÉMIE est chargée à la demande et reste isolée du démarrage", async () => {
  const main = await read("../../src/main.js");
  assert.doesNotMatch(main, /^import\\s+.*qa-academy-app\\.js/m);
  assert.match(main, /await import\\("\.\\/solutions\\/qa-academy\\/qa-academy-app\\.js\\?v=1\\.0\\.0"\\)/);
  assert.match(main, /hasAccess\\(user, "qa-academy"\\)/);
});
