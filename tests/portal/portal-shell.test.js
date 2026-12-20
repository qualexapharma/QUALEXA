import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const html = await readFile(new URL("../../index.html", import.meta.url), "utf8");
const landing = await readFile(new URL("../../js/02-landing.js", import.meta.url), "utf8");
const bindings = await readFile(new URL("../../js/04-app-dashboard-equipment.js", import.meta.url), "utf8");
const styles = await readFile(new URL("../../style.css", import.meta.url), "utf8");

test("the public landing page directs users to the QUALEXA workspace", () => {
  assert.match(html, /Accéder à QUALEXA/);
  assert.match(landing, /loginCta:"Accéder à QUALEXA/);
  assert.match(landing, /loginCta:"Open QUALEXA/);
});

test("the login screen can return to the public QUALEXA landing page", () => {
  assert.match(html, /data-back-landing/);
  assert.match(bindings, /\$all\("\[data-back-landing\]"\)\.forEach\(b=>b\.addEventListener\("click",showLanding\)\)/);
});

test("E-Logbook provides navigation back to the central QUALEXA workspace", () => {
  assert.match(html, /id="returnModuleHubBtn"/);
  assert.match(bindings, /bindElement\("returnModuleHubBtn","click",showModuleHub\)/);
});

test("the QUALEXA 10.01 and E-Logbook 9.42 versions are displayed distinctly", () => {
  assert.match(html, /id="appVersion">QUALEXA · 10\.01/);
  assert.match(html, /V9\.42 – Version locale/);
  assert.doesNotMatch(html, /V9\.38 – Version locale/);
});

test("portal return navigation remains visible on mobile", () => {
  assert.match(styles, /@media\(max-width:650px\)[\s\S]*?\.sidebar-bottom\{display:flex/);
  assert.match(styles, /#returnModuleHubBtn,#logoutBtn\{width:auto;flex:1/);
});
