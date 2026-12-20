import test from "node:test";
import assert from "node:assert/strict";
import { parseCsvText, parseCsvDate, parseCsvBoolean } from "../../src/solutions/elogbook/services/csv-import-parsing.js";

test("parse les CSV séparés par point-virgule avec BOM et champs cités", () => {
 const rows = parseCsvText("\uFEFFcode;name;note\r\nEQ-01;\"Cuve; mélange\";\"ligne 1\nligne 2\"\r\n");
 assert.equal(rows.length, 1);
 assert.deepEqual(rows[0], {line:2,data:{code:"EQ-01",name:"Cuve; mélange",note:"ligne 1\nligne 2"}});
});
test("parse les CSV séparés par virgule et échappe les guillemets doublés", () => {
 const rows = parseCsvText('code,name\nEQ-01,"Cuve ""A"""\n');
 assert.equal(rows[0].data.name, 'Cuve "A"');
});
test("rejette les guillemets non fermés et les en-têtes dupliqués", () => {
 assert.throws(() => parseCsvText('code;name\nEQ-01;"Cuve\n'), /guillemets non fermé/);
 assert.throws(() => parseCsvText('code;code\nA;B\n'), /en-têtes en double/);
});
test("rejette un CSV sans ligne de données", () => {
 assert.throws(() => parseCsvText("code;name\n"), /au moins une ligne de données/);
});
test("parse les dates françaises et refuse les dates calendaires impossibles", () => {
 assert.equal(parseCsvDate("19/12/2026 08:30").getHours(), 8);
 assert.equal(parseCsvDate("31/02/2026"), null);
 assert.equal(parseCsvDate("date invalide"), null);
 assert.equal(parseCsvDate("2026-12-19T08:30:00Z").toISOString(), "2026-12-19T08:30:00.000Z");
});
test("normalise les booléens CSV connus sans accepter les valeurs arbitraires", () => {
 for (const value of ["true","OUI","1","yes"]) assert.equal(parseCsvBoolean(value), true);
 for (const value of ["false","non","0","no","x",""]) assert.equal(parseCsvBoolean(value), false);
});
