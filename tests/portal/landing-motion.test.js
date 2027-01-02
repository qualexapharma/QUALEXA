import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

/** Vérifie que la scène animée est intégrée au site public complet et non en écran superposé. */
test("motion landing is the real public hero and retains existing portal entry points", async () => {
  const html = await read("../../index.html");
  assert.match(html, /class="hero qx-motion-hero"/);
  assert.match(html, /id="qxMotionEnter" data-open-login/);
  assert.match(html, /data-open-solution-overview/);
  assert.match(html, /landing\/scene\.js/);
  assert.match(html, /landing\/motion\.js/);
  assert.doesNotMatch(html, /id="qx-cinematic-gateway"/);
});

/** Vérifie que le catalogue public ne présente que les applications réellement documentées. */
test("motion module catalogue uses repository applications and honest maturity states", async () => {
  const modules = await read("../../landing/modules.js");
  for (const id of ["elogbook", "devi", "capa", "riski", "qa-academy", "clean", "inspect", "network"]) {
    assert.match(modules, new RegExp('id:"' + id + '"'));
  }
  for (const invented of ["Q-CORE", "Q-GMP", "Q-LOG", "Q-CHECK", "Q-ANALYTICS"]) {
    assert.doesNotMatch(modules, new RegExp('nom:"' + invented + '"'));
  }
  assert.match(modules, /legacy-active/);
  assert.match(modules, /planned/);
  assert.match(modules, /development/);
});

/** Vérifie les garde-fous de performance et d'accessibilité de la scène. */
test("motion scene pauses off-screen and caps device pixel ratio", async () => {
  const scene = await read("../../landing/scene.js");
  assert.match(scene, /IntersectionObserver/);
  assert.match(scene, /document\.hidden/);
  assert.match(scene, /Math\.min\(window\.devicePixelRatio \|\| 1, 1\.5\)/);
  assert.match(scene, /prefers-reduced-motion/);
});

/** Vérifie la limite de parallaxe et la traversée qui déclenche la connexion existante. */
test("motion interactions remain accessible and preserve the login flow", async () => {
  const motion = await read("../../landing/motion.js");
  const css = await read("../../landing/landing.css");
  assert.match(motion, /Math\.max\(-8, Math\.min\(8/);
  assert.match(motion, /data-open-login/);
  assert.match(motion, /1200/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /@media\(max-width:900px\)/);
});


/** Vérifie que le récit cinématique traverse toutes les sections publiques, jusqu'au contact. */
test("cinematic story covers the complete public site with accessible chapter navigation", async () => {
  const story = await read("../../landing/story.js");
  const motion = await read("../../landing/motion.js");
  const css = await read("../../landing/landing.css");
  for (const chapter of ['.qx-motion-hero', '#ecosystem', '#solutions', '#consulting', '#academy', '.regulatory-note', '.landing-footer']) {
    assert.ok(story.includes('selector:"' + chapter + '"'), "missing cinematic chapter " + chapter);
  }
  assert.match(story, /aria-label="Navigation dans les scènes QUALEXA"/);
  assert.match(motion, /initCinematicSceneTracking/);
  assert.match(css, /--night:#06151D/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /@media\(max-width:900px\)/);
});


/** Vérifie l'univers orbital, ses huit modules officiels et sa sélection accessible. */
test("interactive quality universe exposes all eight real applications", async () => {
  const html = await read("../../index.html");
  const motion = await read("../../landing/motion.js");
  const css = await read("../../landing/landing.css");
  for (const id of ["elogbook", "devi", "capa", "riski", "clean", "inspect", "qa-academy", "network"]) {
    assert.match(html, new RegExp('data-qx-app="' + id + '"'));
  }
  assert.match(html, /aria-live="polite"/);
  assert.match(motion, /function initQualexaOrbit/);
  assert.match(motion, /aria-pressed/);
  assert.match(css, /\.qx-orbit-universe/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});


/** Vérifie que les connexions de l'univers orbital restent purement visuelles et pilotées par sélection. */
test("orbital connections highlight the selected application without claiming live data", async () => {
  const html = await read("../../index.html");
  const css = await read("../../landing/landing.css");
  assert.match(html, /class="qx-orbit-connections"/);
  for (const id of ["elogbook", "devi", "capa", "riski", "clean", "inspect", "qa-academy", "network"]) {
    assert.match(html, new RegExp('data-link="' + id + '"'));
  }
  assert.match(css, /data-active-app="elogbook"/);
  assert.match(css, /qx-orbit-dataflow/);
  assert.match(css, /prefers-reduced-motion:reduce/);
});
