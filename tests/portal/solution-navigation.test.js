import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

/** Vérifie que les quatre solutions chargées à la demande disposent d'un espace plein écran. */
test("DEVI, RISKI, ACADEMIE and NETWORK mount in isolated full-screen workspaces", async () => {
  const main = await read("../../src/main.js");
  for (const id of ["devi", "riski", "qa-academy", "network"]) {
    const branch = main.slice(main.indexOf('if (id === "' + id + '")'));
    assert.ok(branch.includes('className = "qx-module-fullscreen"'), id + " must use the full-screen shell");
    assert.ok(branch.includes('document.body.append(workspace)'), id + " must leave the portal container");
    assert.ok(branch.includes('document.getElementById("moduleView")?.classList.add("hidden")'), id + " must hide the portal view");
  }
});

/** Vérifie que chaque solution active expose un contrôle de retour raccordé à son événement portail. */
test("each active solution exposes a portal return control", async () => {
  const devi = await read("../../src/solutions/devi/devi-app.js");
  const riski = await read("../../src/solutions/riski/riski-app.js");
  const academy = await read("../../src/solutions/qa-academy/qa-academy-app.js");
  const network = await read("../../src/solutions/network/network-app.js");
  assert.match(devi, /data-back/);
  assert.match(riski, /data-qri-back/);
  assert.match(academy, /data-portal-back[\s\S]*academoe:back/);
  assert.match(network, /data-portal-back[\s\S]*network:back/);
});


/** Vérifie que la grille du portail combine une densité compacte et un zoom au survol sans reflow. */
test("portal catalogue combines compact cards with non-displacing hover zoom", async () => {
  const css = await read("../../style.css");
  assert.match(css, /\.qx-module-grid\{display:grid;grid-template-columns:repeat\(3,minmax\(0,1fr\)\).*?gap:10px/s);
  assert.match(css, /\.qx-module-grid \.module-card:hover,\.qx-module-grid \.module-card:focus-within\{z-index:2;transform:scale\(1\.035\)/);
  assert.match(css, /@media\(max-width:1050px\).*?grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/s);
  assert.match(css, /@media\(max-width:650px\).*?grid-template-columns:1fr/s);
});
