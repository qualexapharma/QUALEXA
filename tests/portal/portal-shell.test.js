import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
const landing = await readFile(new URL("../../js/02-landing.js", import.meta.url), "utf8");
const bindings = await readFile(new URL("../../js/04-app-dashboard-equipment.js", import.meta.url), "utf8");
const main = await readFile(new URL("../../src/main.js", import.meta.url), "utf8");

test("the public landing page directs users to the QUALEXA workspace", () => {
  assert.match(html, /Accéder à QUALEXA/);
  assert.match(landing, /loginCta:"Accéder à QUALEXA/);
  assert.match(landing, /loginCta:"Open QUALEXA/);
});

test("the login screen can return to the public QUALEXA landing page", () => {
  assert.match(html, /data-back-landing/);
  assert.match(bindings, /\$all\("\[data-back-landing\]"\)\.forEach\(b=>b\.addEventListener\("click",showLanding\)\)/);
});

test("the obsolete post-login application portal is removed", () => {
  assert.doesNotMatch(html, /id="moduleView"/);
  assert.doesNotMatch(html, /Bienvenue dans ton espace/);
  assert.doesNotMatch(html, /class="module-grid"/);
  assert.match(main, /data-qualexa-home/);
  assert.match(main, /qualexaModuleRouteHost/);
});

test("the portal and E-Logbook display their current version labels", () => {
  assert.match(html, /id="appVersion">QUALEXA · 10\.05/);
  assert.match(html, /QUALEXA 10\.02 · Version locale/);
  assert.doesNotMatch(html, /V9\.\d+/);
});

test("global Home navigation returns to the public landing page", () => {
  assert.match(main, /const goHome=\(\)=>/);
  assert.match(main, /getElementById\("landingView"\)\?\.classList\.remove\("hidden"\)/);
  assert.doesNotMatch(main, /moduleView/);
});
