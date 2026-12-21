import { loadLegacyRuntime } from "./infrastructure/legacy/legacy-runtime.js";
import { createNotificationService } from "./core/notifications/notification-service.js";
import { authenticateLocalUser } from "./core/authentication/local-authentication.js";
import { createPermissionService } from "./core/permissions/permission-service.js";
import { hasModuleAccess } from "./core/permissions/module-access.js";
import { createElogbookDeviBridge } from "./integrations/elogbook-devi/bridge.js";
import { createAuditService } from "./core/audit-trail/audit-service.js";
import { createOrganizationService } from "./core/companies/organization-service.js";
import { createArchiveSnapshot, normalizeArchiveForRestore } from "./solutions/elogbook/services/archive-service.js";
import { normalizeEquipmentInput, validateEquipmentInput, buildEquipmentRecord } from "./solutions/elogbook/services/equipment-domain.js";
import { canSignRealization, canVerifyStructure, canVerifyQA, canRejectOperation, canCorrectOperation, canCancelOperation, canLogicallyDeleteOperation, getOperationActionEligibility } from "./solutions/elogbook/services/operation-workflow-policy.js";
import { prepareOperationRejection, prepareOperationCorrection } from "./solutions/elogbook/services/operation-transitions.js";
import { DEPARTMENTS, USER_DEPARTMENTS, OPERATION_DOMAINS, TYPES, operationDomainsForStructure } from "./solutions/elogbook/services/operation-catalog.js";

// Le catalogue métier extrait est injecté avant le chargement du runtime classique.
window.QUALEXA_OPERATION_CATALOG = Object.freeze({ DEPARTMENTS, USER_DEPARTMENTS, OPERATION_DOMAINS, TYPES, operationDomainsForStructure });
// Instance CORE unique, partagée par toutes les solutions QUALEXA.
window.QUALEXA_NOTIFICATIONS = createNotificationService({ getContext: () => window.QUALEXA_CORE_CONTEXT?.() || null });
window.QUALEXA_AUTHENTICATION = Object.freeze({ authenticateLocalUser });
window.QUALEXA_PERMISSION_SERVICE = Object.freeze({ createPermissionService });
window.QUALEXA_MODULE_ACCESS = Object.freeze({ hasAccess: hasModuleAccess });
window.QUALEXA_ELOGBOOK_DEVI_FACTORY = Object.freeze({ createElogbookDeviBridge });
window.QUALEXA_AUDIT_SERVICE = Object.freeze({ createAuditService });
window.QUALEXA_ORGANIZATION_SERVICE = Object.freeze({ createOrganizationService });
window.QUALEXA_ARCHIVE_SERVICE = Object.freeze({ createArchiveSnapshot, normalizeArchiveForRestore });
window.QUALEXA_EQUIPMENT_DOMAIN = Object.freeze({ normalizeEquipmentInput, validateEquipmentInput, buildEquipmentRecord });
window.QUALEXA_OPERATION_WORKFLOW_POLICY = Object.freeze({ canSignRealization, canVerifyStructure, canVerifyQA, canRejectOperation, canCorrectOperation, canCancelOperation, canLogicallyDeleteOperation, getOperationActionEligibility });
window.QUALEXA_OPERATION_TRANSITIONS = Object.freeze({ prepareOperationRejection, prepareOperationCorrection });
/**
 * Point d'entrée QUALEXA.
 * Le runtime historique reste chargé comme adaptateur de compatibilité.
 */
export { SOLUTIONS, getSolutionById, getAvailableSolutions } from "./portal/applications/solution-registry.js";
export { renderSolutionCatalogue } from "./portal/applications/portal-bootstrap.js";

function renderModuleWorkspace() {
  const hub = document.querySelector("#moduleView .module-hub-main");
  const grid = hub?.querySelector(".module-grid");
  if (!hub || !grid || hub.dataset.modulePagesReady === "true") return;
  hub.dataset.modulePagesReady = "true";

  const modules = [
    ["elogbook", "EL / 01", "E-Logbook GMP", "Registres électroniques, traçabilité des événements sur les équipements et suivi des opérations.", "EL"],
    ["devi", "DV / 02", "QUALEXA DEVI", "Gestion des déviations, des plans d’action et du suivi CAPA dans un espace unique.", "DV"],
    ["core-admin", "CORE", "Administration CORE", "Comptes utilisateurs, entreprises, structures et habilitations communes à toutes les solutions.", "CORE"],
    ["riski", "RK / 04", "QUALEXA RISKI", "Gestion des risques qualité.", "RK"],
    ["qa-academy", "QA / 05", "QUALEXA ACADEMIE", "Plateforme spécialisée dans la formation en assurance qualité et management de la qualité.", "QA"],
    ["clean", "CL / 06", "QUALEXA CLEAN", "Validation du nettoyage et suivi des projets.", "CL"],
    ["network", "NW / 07", "QUALEXA NETWORK", "Réseau professionnel international dédié à l’industrie pharmaceutique.", "NW"]
  ];

  grid.replaceChildren();
  grid.classList.add("qx-module-grid");
  for (const [id, code, name, description, icon] of modules) {
    const card = document.createElement("article");
    card.className = "module-card" + (["elogbook", "devi", "core-admin", "network", "qa-academy"].includes(id) ? " module-card-active" : " module-card-disabled");
    const codeEl = document.createElement("div"); codeEl.className = "module-card-code"; codeEl.textContent = code;
    const iconEl = document.createElement("div"); iconEl.className = "module-card-icon"; iconEl.textContent = icon;
    const title = document.createElement("h2"); title.textContent = name;
    const desc = document.createElement("p"); desc.textContent = description;
    const button = document.createElement("button"); button.type = "button"; button.className = ["elogbook", "devi", "core-admin", "network", "qa-academy"].includes(id) ? "primary" : "secondary"; button.dataset.openModule = id; button.textContent = id === "elogbook" ? "Ouvrir E-Logbook →" : id === "core-admin" ? "Ouvrir Administration CORE →" : id === "devi" ? "Ouvrir QUALEXA DEVI →" : id === "network" ? "Découvrir QUALEXA NETWORK →" : id === "qa-academy" ? "Ouvrir QUALEXA ACADEMIE →" : "Découvrir le module →";
    const status = document.createElement("span"); status.className = "module-availability"; status.textContent = id === "elogbook" ? "Disponible · QUALEXA 10.02" : id === "devi" ? "Prototype fonctionnel · Développement" : id === "core-admin" ? "Socle commun QUALEXA" : id === "network" ? "NETWORK V2.4.2 · Espace professionnel" : id === "qa-academy" ? "ACADEMIE V1.23.2 · 22 parcours AQ" : "En cours de création";
    card.append(codeEl, iconEl, title, desc, button, status);
    grid.append(card);
  }

  const detail = document.createElement("section");
  detail.id = "moduleDetailPage";
  detail.className = "qx-module-detail hidden";
  detail.setAttribute("aria-live", "polite");
  hub.append(detail);

  grid.addEventListener("click", async event => {
    const button = event.target.closest("[data-open-module]");
    if (!button) return;
    const id = button.dataset.openModule;
    if (id === "elogbook") {
      if (typeof window.enterElogbook === "function") { window.enterElogbook(); }
      else { console.error("[QUALEXA] Le point d’entrée E-Logbook n’est pas exposé."); }
      return;
    }
    if (id === "core-admin") {
      const opened = window.QUALEXA_CORE_ADMIN?.open?.();
      if (!opened) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès réservé aux administrateurs globaux et modérateurs entreprise.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
      }
      return;
    }
    if (id === "devi") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "devi")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : ton compte ne dispose pas de l’habilitation d’accès à QUALEXA DEVI. Demande à l’administrateur global de l’attribuer.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = hub.querySelector("#deviWorkspace");
      if (!workspace) { workspace = document.createElement("section"); workspace.id = "deviWorkspace"; hub.append(workspace); }
      workspace.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        // DEVI est chargé à la demande : une erreur dans ce module ne doit
        // jamais empêcher le portail, E-Logbook ou l'authentification de démarrer.
        const { mountDevi } = await import("./solutions/devi/devi-app.js?v=1.41");
        mountDevi(workspace);
        workspace.addEventListener("devi:back", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
      } catch (error) {
        console.error("[QUALEXA DEVI] Échec du chargement du module.", error);
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA DEVI n’a pas pu être chargé. Le portail et les autres modules restent disponibles.";
        const back = document.createElement("button");
        back.type = "button";
        back.className = "secondary";
        back.textContent = "← Retour aux modules";
        back.addEventListener("click", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
        workspace.append(panel, diagnostic, back);
      }
      return;
    }
    if (id === "qa-academy") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "qa-academy")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : l’administrateur doit attribuer l’habilitation QUALEXA ACADEMIE à ton compte.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = hub.querySelector("#qaAcademyWorkspace");
      if (!workspace) {
        workspace = document.createElement("section");
        workspace.id = "qaAcademyWorkspace";
        hub.append(workspace);
      }
      workspace.replaceChildren();
      workspace.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        const styleId = "qualexa-qa-academy-style";
        if (!document.getElementById(styleId)) {
          const stylesheet = document.createElement("link");
          stylesheet.id = styleId;
          stylesheet.rel = "stylesheet";
          stylesheet.href = "./src/solutions/qa-academy/qa-academy.css?v=1.23.2";
          document.head.append(stylesheet);
        }
        const { mountQaAcademy } = await import("./solutions/qa-academy/qa-academy-app.js?v=1.23.2");
        mountQaAcademy(workspace, { user });
        workspace.addEventListener("academoe:back", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
      } catch (error) {
        console.error("[QUALEXA ACADEMIE] Échec du chargement du module.", {
          version: "1.23.2",
          name: error?.name || "Erreur inconnue",
          message: error?.message || String(error),
          stack: error?.stack || null
        });
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA ACADEMIE n’a pas pu être chargé. Les autres modules restent disponibles.";
        // En développement, afficher le motif technique évite de masquer
        // une erreur d'import ou de montage derrière un message générique.
        const diagnostic = document.createElement("details");
        diagnostic.className = "qxa-load-diagnostic";
        const summary = document.createElement("summary");
        summary.textContent = "Afficher le détail technique";
        const diagnosticText = document.createElement("pre");
        diagnosticText.textContent = [error?.name || "Erreur", error?.message || String(error)].join(": ");
        diagnostic.append(summary, diagnosticText);
        const back = document.createElement("button");
        back.type = "button";
        back.className = "secondary";
        back.textContent = "← Retour aux solutions";
        back.addEventListener("click", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
        workspace.append(panel, back);
      }
      return;
    }
    if (id === "network") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "network")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : l’administrateur doit attribuer l’habilitation QUALEXA NETWORK à ton compte.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = hub.querySelector("#networkWorkspace");
      if (!workspace) {
        workspace = document.createElement("section");
        workspace.id = "networkWorkspace";
        hub.append(workspace);
      }
      workspace.replaceChildren();
      workspace.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        // La feuille de style est versionnée comme le module pour éviter un cache obsolète.
        const styleId = "qualexa-network-style";
        if (!document.getElementById(styleId)) {
          const stylesheet = document.createElement("link");
          stylesheet.id = styleId;
          stylesheet.rel = "stylesheet";
          stylesheet.href = "./src/solutions/network/network.css?v=2.4.3";
          document.head.append(stylesheet);
        }
        // NETWORK est chargé à la demande afin de ne pas alourdir le démarrage des autres solutions.
        const { mountNetwork } = await import("./solutions/network/network-app.js?v=2.4.3");
        mountNetwork(workspace);
        workspace.addEventListener("network:back", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
      } catch (error) {
        console.error("[QUALEXA NETWORK] Échec du chargement du module.", error);
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA NETWORK n’a pas pu être chargé. Les autres solutions restent disponibles.";
        const back = document.createElement("button");
        back.type = "button";
        back.className = "secondary";
        back.textContent = "← Retour aux solutions";
        back.addEventListener("click", () => {
          workspace.replaceChildren();
          grid.classList.remove("hidden");
        }, { once: true });
        workspace.append(panel, back);
      }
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
    // Prépare les routes des modules avant le runtime historique : DEVI reste
    // accessible depuis le portail même si un composant legacy échoue ensuite.
    renderModuleWorkspace();
    await loadLegacyRuntime();
    // Contrôle d'accès E-Logbook à chaque ouverture depuis le portail.
    const legacyEnterElogbook = window.enterElogbook;
    if (typeof legacyEnterElogbook === "function" && !legacyEnterElogbook.__moduleAccessGuard) {
      const guardedEnter = (...args) => {
        const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
        if (!hasModuleAccess(user, "elogbook")) {
          const target = document.querySelector("#toast");
          if (target) { target.textContent = "Accès refusé : habilitation E-Logbook absente."; target.classList.add("show"); }
          return false;
        }
        return legacyEnterElogbook(...args);
      };
      guardedEnter.__moduleAccessGuard = true;
      window.enterElogbook = guardedEnter;
    }
    // Le second appel est sans effet grâce au garde modulePagesReady.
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
