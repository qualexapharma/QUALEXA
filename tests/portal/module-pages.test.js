import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const entry = await readFile(new URL("../../src/main.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../../style.css", import.meta.url), "utf8");

test("the portal keeps CAPA in the solution registry and includes CAPA workflow in DEVI", () => {
  for (const id of ["elogbook", "devi", "riski", "qa-academy", "clean"]) {
    assert.match(entry, new RegExp('"' + id + '"'));
  }
  assert.match(entry, /capa:\s*\{\s*code: "CP \/ 03", name: "QUALEXA CAPA"/);\n  assert.match(entry, /CAPA intégrées, responsables et échéances/);
  assert.match(entry, /suivi CAPA dans un espace unique/);
});

test("planned modules open a presentation page and are clearly marked in development", () => {
  assert.match(entry, /moduleDetailPage/);
  assert.match(entry, /En cours de création/);
  assert.match(entry, /Périmètre fonctionnel prévu/);
  assert.match(entry, /n'est pas encore disponible pour une utilisation opérationnelle/);
  assert.match(entry, /Retour aux modules/);
});

test("E-Logbook continues to open the existing application", () => {
  assert.match(entry, /window\.enterElogbook\(\)/);
});

test("module presentation pages have responsive styles", () => {
  assert.match(styles, /\.qx-module-detail/);
  assert.match(styles, /@media\(max-width:760px\)/);
});
