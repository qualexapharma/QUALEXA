/**
 * Point d'entrée QUALEXA.
 * Le runtime historique reste chargé comme adaptateur de compatibilité.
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

const MODULE_DETAILS = Object.freeze({
  elogbook: { summary: "Registres électroniques, gestion des équipements, suivi des opérations et traçabilité.", features: ["Registres et opérations", "Gestion des équipements", "Vérifications et signatures", "Audit trail et exports"], status: "Version locale disponible" },
  devi: { summary: "Centraliser les déviations qualité, documenter les investigations et suivre les décisions jusqu'à leur clôture.", features: ["Déclaration et qualification des déviations", "Investigation et analyse des causes", "Évaluation d'impact et décisions AQ", "Suivi des actions et clôture"], status: "Module en cours de création" },
  capa: { summary: "Planifier et piloter les actions correctives et préventives, de leur attribution à la vérification d'efficacité.", features: ["Création des actions", "Attribution des responsables et échéances", "Suivi de l'avancement", "Vérification d'efficacité"], status: "Module en cours de création" },
  riski: { summary: "Structurer les analyses de risques qualité et suivre les mesures de maîtrise associées.", features: ["Analyses de risques", "Matrices AMDEC", "Évaluation et hiérarchisation", "Suivi des mesures de maîtrise"], status: "Module en cours de création" },
  "qa-academy": { summary: "Développer les compétences qualité pharmaceutique à travers des parcours de formation pratiques.", features: ["Parcours de formation", "Contenus BPF/GMP", "Évaluations des acquis", "Suivi des formations"], status: "Module en cours de création" },
  clean: { summary: "Accompagner les études et projets de validation du nettoyage avec des calculs et un suivi structurés.", features: ["Approches 10 ppm, MACO et PDE", "Détermination du worst-case", "Calculs et paramètres documentés", "Suivi des projets de validation"], status: "Module en cours de création" }
});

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

function renderModuleWorkspace() {
  const hub = document.querySelector("#moduleView .module-hub-main");
  const grid = hub?.querySelector(".module-grid");
  if (!hub || !grid || hub.dataset.modulePagesReady === "true") return;
  hub.dataset.modulePagesReady = "true";

  const modules = [
    ["elogbook", "EL / 01", "E-Logbook GMP", "Registres électroniques, équipements et traçabilité.", "EL"],
    ["devi", "DV / 02", "QUALEXA DEVI", "Gestion des déviations et investigations qualité.", "DV"],
    ["capa", "CP / 03", "QUALEXA CAPA", "Gestion des actions correctives et préventives.", "CP"],
    ["riski", "RK / 04", "QUALEXA RISKI", "Gestion des risques qualité.", "RK"],
    ["qa-academy", "QA / 05", "QUALEXA QA Academy", "Formation et développement des compétences qualité.", "QA"],
    ["clean", "CL / 06", "QUALEXA CLEAN", "Validation du nettoyage et suivi des projets.", "CL"]
  ];

  grid.replaceChildren();
  grid.classList.add("qx-module-grid");
  for (const [id, code, name, description, icon] of modules) {
    const card = document.createElement("article");
    card.className = "module-card" + (id === "elogbook" ? " module-card-active" : " module-card-disabled");
    const codeEl = document.createElement("div"); codeEl.className = "module-card-code"; codeEl.textContent = code;
    const iconEl = document.createElement("div"); iconEl.className = "module-card-icon"; iconEl.textContent = icon;
    const title = document.createElement("h2"); title.textContent = name;
    const desc = document.createElement("p"); desc.textContent = description;
    const button = document.createElement("button"); button.type = "button"; button.className = id === "elogbook" ? "primary" : "secondary"; button.dataset.openModule = id; button.textContent = id === "elogbook" ? "Ouvrir E-Logbook →" : "Découvrir le module →";
    const status = document.createElement("span"); status.className = "module-availability"; status.textContent = id === "elogbook" ? "Disponible · Version locale" : "En cours de création";
    card.append(codeEl, iconEl, title, desc, button, status);
    grid.append(card);
  }

  const detail = document.createElement("section");
  detail.id = "moduleDetailPage";
  detail.className = "qx-module-detail hidden";
  detail.setAttribute("aria-live", "polite");
  hub.append(detail);

  grid.addEventListener("click", event => {
    const button = event.target.closest("[data-open-module]");
    if (!button) return;
    const id = button.dataset.openModule;
    if (id === "elogbook") {
      if (typeof window.enterElogbook === "function") window.enterElogbook();
      return;
    }
    const module = modules.find(item => item[0] === id);
    const info = MODULE_DETAILS[id];
    if (!module || !info) return;
    const [ , code, name ] = module;
    const heading = document.createElement("div"); heading.className = "qx-detail-heading";
    const tag = document.createElement("span"); tag.className = "section-tag"; tag.textContent = code + " / QUALEXA SOLUTION";
    const title = document.createElement("h1"); title.textContent = name;
    const status = document.createElement("span"); status.className = "qx-detail-status"; status.textContent = info.status;
    const summary = document.createElement("p"); summary.className = "qx-detail-summary"; summary.textContent = info.summary;
    const listTitle = document.createElement("h2"); listTitle.textContent = "Périmètre fonctionnel prévu";
    const list = document.createElement("ul"); list.className = "qx-detail-features";
    for (const feature of info.features) { const li = document.createElement("li"); li.textContent = feature; list.append(li); }
    const note = document.createElement("p"); note.className = "qx-detail-note"; note.textContent = "Cette solution est actuellement en cours de conception et de développement. Elle n'est pas encore disponible pour une utilisation opérationnelle.";
    const back = document.createElement("button"); back.type = "button"; back.className = "primary"; back.textContent = "← Retour aux modules";
    back.addEventListener("click", () => { detail.classList.add("hidden"); grid.classList.remove("hidden"); detail.replaceChildren(); });
    heading.append(tag, title, status);
    detail.replaceChildren(heading, summary, listTitle, list, note, back);
    grid.classList.add("hidden");
    detail.classList.remove("hidden");
    detail.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

export async function startQualexa() {
  if (window.__QUALEXA_LEGACY_RUNTIME_STARTED__) return;
  window.__QUALEXA_LEGACY_RUNTIME_STARTED__ = true;
  try {
    for (const src of LEGACY_RUNTIME) await loadClassicScript(src);
    renderModuleWorkspace();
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
