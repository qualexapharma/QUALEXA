/**
 * Point d'entrée QUALEXA.
 *
 * Le portail et les services modulaires sont exposés ici. Tant que les vues et
 * parcours E-Logbook n'ont pas tous atteint la parité, le runtime historique
 * est chargé comme adaptateur de compatibilité, dans son ordre d'origine.
 * Les scripts historiques restent inchangés et leurs données ne sont pas migrées.
 */
export { SOLUTIONS, getSolutionById, getAvailableSolutions } from "./portal/applications/solution-registry.js";
export { renderSolutionCatalogue } from "./portal/applications/portal-bootstrap.js";

const LEGACY_RUNTIME = Object.freeze([
  "js/01-core.js",
  "js/02-landing.js",
  "js/03-supplementary-registers.js",
  "js/04-app-dashboard-equipment.js",
  "js/05-audit.js",
  "js/06-operations-workflow.js",
  "js/07-exports-settings.js",
  "js/08-authentication.js",
  "js/10-csv-import.js",
  "js/09-users-permissions.js"
]);

function loadClassicScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = new URL(src, document.baseURI).href;
    script.async = false;
    script.onload = () => resolve(src);
    script.onerror = () => reject(new Error(`Échec du chargement du composant de compatibilité : ${src}`));
    document.body.append(script);
  });
}

export async function startQualexa() {
  if (window.__QUALEXA_LEGACY_RUNTIME_STARTED__) return;
  window.__QUALEXA_LEGACY_RUNTIME_STARTED__ = true;
  try {
    for (const src of LEGACY_RUNTIME) await loadClassicScript(src);
    document.documentElement.dataset.qualexaRuntime = "ready";
  } catch (error) {
    window.__QUALEXA_LEGACY_RUNTIME_STARTED__ = false;
    document.documentElement.dataset.qualexaRuntime = "error";
    console.error("[QUALEXA] Initialisation interrompue.", error);
    const message = document.createElement("p");
    message.setAttribute("role", "alert");
    message.className = "local-mode-banner";
    message.textContent = "Le chargement de l’application a échoué. Recharge la page ou contacte l’administrateur.";
    document.body.prepend(message);
    throw error;
  }
}

startQualexa();
