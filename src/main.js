import { loadLegacyRuntime } from "./infrastructure/legacy/legacy-runtime.js";
import { setupNewsletterSignup } from "./portal/newsletter.js";
import { createNotificationService } from "./core/notifications/notification-service.js";
import { authenticateLocalUser } from "./core/authentication/local-authentication.js";
import { createPermissionService } from "./core/permissions/permission-service.js";
import { hasModuleAccess } from "./core/permissions/module-access.js";
import { createElogbookDeviBridge } from "./integrations/elogbook-devi/bridge.js";
import { createAuditService } from "./core/audit-trail/audit-service.js";
import { createOrganizationService } from "./core/companies/organization-service.js";
import { createCorePeopleServices } from "./core/people/people-service.js";
import { createArchiveSnapshot, normalizeArchiveForRestore } from "./solutions/elogbook/services/archive-service.js";
import { normalizeEquipmentInput, validateEquipmentInput, buildEquipmentRecord } from "./solutions/elogbook/services/equipment-domain.js";
import { canSignRealization, canVerifyStructure, canVerifyQA, canRejectOperation, canCorrectOperation, canCancelOperation, canLogicallyDeleteOperation, getOperationActionEligibility } from "./solutions/elogbook/services/operation-workflow-policy.js";
import { prepareOperationRejection, prepareOperationCorrection } from "./solutions/elogbook/services/operation-transitions.js";
import { DEPARTMENTS, USER_DEPARTMENTS, OPERATION_DOMAINS, TYPES, operationDomainsForStructure } from "./solutions/elogbook/services/operation-catalog.js";
import { calculateInventoryBalances, validateInventoryMovement } from "./solutions/elogbook/services/inventory-ledger.js";

// Le catalogue métier extrait est injecté avant le chargement du runtime classique.
window.QUALEXA_OPERATION_CATALOG = Object.freeze({ DEPARTMENTS, USER_DEPARTMENTS, OPERATION_DOMAINS, TYPES, operationDomainsForStructure });
window.QUALEXA_INVENTORY_LEDGER = Object.freeze({ calculateInventoryBalances, validateInventoryMovement });
// Instance CORE unique, partagée par toutes les solutions QUALEXA.
window.QUALEXA_NOTIFICATIONS = createNotificationService({ getContext: () => window.QUALEXA_CORE_CONTEXT?.() || null });
window.QUALEXA_AUTHENTICATION = Object.freeze({ authenticateLocalUser });
window.QUALEXA_PERMISSION_SERVICE = Object.freeze({ createPermissionService });
window.QUALEXA_MODULE_ACCESS = Object.freeze({ hasAccess: hasModuleAccess });
window.QUALEXA_ELOGBOOK_DEVI_FACTORY = Object.freeze({ createElogbookDeviBridge });
window.QUALEXA_AUDIT_SERVICE = Object.freeze({ createAuditService });
window.QUALEXA_ORGANIZATION_SERVICE = Object.freeze({ createOrganizationService });
// Factory CORE commune ; nécessite un repository serveur authentifié pour activer les données personnelles.
// Client HTTP adapter : repository PostgreSQL et service métier restent exclusivement serveur.
window.QUALEXA_CORE_ADMIN_API = (() => {
  async function request(path, { method = "GET", body } = {}) {
    const headers = { accept: "application/json" };
    if (body !== undefined) headers["content-type"] = "application/json";
    if (method !== "GET" && method !== "HEAD") {
      const csrf = window.QUALEXA_CSRF_TOKEN?.() || document.querySelector('meta[name="csrf-token"]')?.content;
      if (csrf) headers["x-csrf-token"] = csrf;
    }
    const response = await fetch(path, { method, headers, credentials: "same-origin", cache: "no-store", body: body === undefined ? undefined : JSON.stringify(body) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw Object.assign(new Error(payload.error || "CORE_ADMIN_HTTP_ERROR"), { status: response.status });
    return payload.data;
  }
  const query = values => new URLSearchParams(Object.entries(values).filter(([, value]) => value !== undefined && value !== null && value !== "")).toString();
  return Object.freeze({
    companyUsers: Object.freeze({
      list: (filters = {}, pagination = {}) => request("/api/core/company/users?" + query({ q: filters.query, status: filters.status, page: pagination.page || 1, pageSize: pagination.pageSize || 25 }))
    }),
    accounts: Object.freeze({
      list: (filters = {}, pagination = {}) => request("/api/core/admin/accounts?" + query({ q: filters.query, companyId: filters.companyId, status: filters.status, page: pagination.page || 1, pageSize: pagination.pageSize || 25 })),
      create: account => request("/api/core/admin/accounts", { method: "POST", body: account }),
      update: (id, account) => request("/api/core/admin/accounts/" + encodeURIComponent(id), { method: "PUT", body: account }),
      setStatus: (id, status, reason) => request("/api/core/admin/accounts/" + encodeURIComponent(id) + "/status", { method: "PATCH", body: { status, reason } }),
      audit: (id, pagination = {}) => request("/api/core/admin/accounts/" + encodeURIComponent(id) + "/audit?" + query(pagination))
    }),
    organizations: Object.freeze({
      list: pagination => request("/api/core/admin/organizations?" + query(pagination || {})),
      create: organization => request("/api/core/admin/organizations", { method: "POST", body: organization }),
      update: (id, organization) => request("/api/core/admin/organizations/" + encodeURIComponent(id), { method: "PUT", body: organization })
    }),
    structures: Object.freeze({
      list: (companyId, pagination = {}) => request("/api/core/admin/structures?" + query({ companyId, ...pagination })),
      create: structure => request("/api/core/admin/structures", { method: "POST", body: structure }),
      setStatus: (id, active, reason) => request("/api/core/admin/structures/" + encodeURIComponent(id) + "/status", { method: "PATCH", body: { active, reason } })
    }),
    roles: Object.freeze({ list: () => request("/api/core/admin/roles") }),
    access: Object.freeze({ assignModules: (id, modules, reason) => request("/api/core/admin/accounts/" + encodeURIComponent(id) + "/modules", { method: "PUT", body: { modules, reason } }) })
  });
})();
window.QUALEXA_ENTERPRISE_API = (() => {
  const query = values => new URLSearchParams(Object.entries(values).filter(([,value])=>value!==undefined&&value!==null&&value!=="")).toString();
  async function request(path,{method="GET",body}={}) {
    const headers={accept:"application/json"};
    if(body!==undefined)headers["content-type"]="application/json";
    if(!["GET","HEAD"].includes(method)){
      const csrf=window.QUALEXA_CSRF_TOKEN?.();
      if(csrf)headers["x-qualexa-csrf"]=csrf;
    }
    const response=await fetch(path,{method,headers,credentials:"same-origin",cache:"no-store",body:body===undefined?undefined:JSON.stringify(body)});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok)throw Object.assign(new Error(payload.error||"CORE_MASTER_DATA_HTTP_ERROR"),{status:response.status,code:payload.error});
    return payload.data;
  }
  const scoped=(companyId)=>query({companyId});
  return Object.freeze({
    list:(category,companyId)=>request("/api/core/master-data/"+encodeURIComponent(category)+"?"+scoped(companyId)),
    create:(category,input,companyId)=>request("/api/core/master-data/"+encodeURIComponent(category)+"?"+scoped(companyId),{method:"POST",body:input}),
    update:(category,id,changes,companyId)=>request("/api/core/master-data/"+encodeURIComponent(category)+"/"+encodeURIComponent(id)+"?"+scoped(companyId),{method:"PUT",body:changes}),
    listCompanyUsers:companyId=>request("/api/core/master-data/users?"+scoped(companyId)),
    listSites:companyId=>request("/api/core/master-data/sites?"+scoped(companyId)),
    createSite:(input,companyId)=>request("/api/core/master-data/sites?"+scoped(companyId),{method:"POST",body:input}),
    updateSite:(id,changes,companyId)=>request("/api/core/master-data/sites/"+encodeURIComponent(id)+"?"+scoped(companyId),{method:"PUT",body:changes}),
    setUserSiteAccess:(userId,siteIds,companyId)=>request("/api/core/master-data/users/"+encodeURIComponent(userId)+"/sites?"+scoped(companyId),{method:"PUT",body:{site_ids:siteIds}}),
    listRolePermissions:companyId=>request("/api/core/master-data/roles?"+scoped(companyId)),
    setRolePermissions:(role,category,rights,companyId)=>request("/api/core/master-data/roles/"+encodeURIComponent(role)+"/permissions?"+scoped(companyId),{
      method:"PUT",body:{category,create:rights?.create===true,update:rights?.update===true}
    }),
    setUserPermissions:async(userId,permissions,companyId)=>{
      const results=[];
      for(const [category,rights] of Object.entries(permissions||{})){
        results.push(await request("/api/core/master-data/users/"+encodeURIComponent(userId)+"/permissions?"+scoped(companyId),{
          method:"PUT",body:{category,create:rights?.create===true,update:rights?.update===true}
        }));
      }
      return results;
    }
  });
})();
window.QUALEXA_CORE_PEOPLE_FACTORY = Object.freeze({ createCorePeopleServices });
// Activation uniquement si l’infrastructure fournit un repository serveur de confiance.
// En son absence, les écrans Q-NETWORK restent en mode indisponible (aucune fausse persistance).
if (window.QUALEXA_CORE_REPOSITORY) {
  window.QUALEXA_CORE_SERVICES = createCorePeopleServices({
    repository: window.QUALEXA_CORE_REPOSITORY,
    getContext: () => window.QUALEXA_CORE_CONTEXT?.() || null
  });
}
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

/**
 * QUALEXA — présentation flottante des solutions depuis la grille d'accueil.
 * V1.47.0 : une seule fenêtre réutilisable, calquée sur la présentation QUALEXA Q-LOGBOOK.
 * Les descriptions distinguent les fonctions disponibles des éléments en préparation.
 */
function setupSolutionOverviewModal() {
  const modal = document.getElementById("solutionOverviewModal");
  if (!modal || modal.dataset.bound === "true") return;
  modal.dataset.bound = "true";
  const catalogue = {
    elogbook: {
      code: "EL / 01", name: "QUALEXA Q-LOGBOOK",
      lead: "Digitalisez les registres et opérations pharmaceutiques tout en renforçant la traçabilité des équipements et des interventions.",
      features: ["Registres électroniques des équipements et opérations", "Enregistrements structurés et suivi des statuts", "Circuits de vérification et signatures", "Audit trail et traçabilité des actions", "Recherche et consultation des enregistrements", "Extraction et rapports PDF"],
      note: "Solution disponible en version locale de développement. Les fonctions et habilitations dépendent de la configuration de l’environnement."
    },
    devi: {
      code: "DV / 02", name: "QUALEXA Q-DEVI",
      lead: "Structurez le traitement des événements qualité, de leur déclaration jusqu'à l'investigation et au suivi des actions.",
      features: ["Déclaration et qualification des incidents", "Ouverture et suivi des déviations avec référence par entreprise", "Investigation et analyse des causes", "Méthodes 5 Pourquoi et brainstorming", "CAPA intégrées, responsables et échéances", "Suivi des preuves et vérification d'efficacité"],
      note: "Prototype accessible en environnement de développement. Les fonctionnalités opérationnelles sont soumises aux habilitations attribuées."
    },
    capa: {
      code: "CP / 03", name: "QUALEXA CAPA",
      lead: "Un espace prévu pour planifier, suivre et évaluer les actions correctives et préventives issues des processus qualité.",
      features: ["Plans d'actions correctives et préventives", "Attribution des responsables et échéances", "Suivi de l'avancement et des retards", "Collecte des preuves de réalisation", "Évaluation documentée de l'efficacité"],
      note: "Solution en préparation : cette présentation décrit le périmètre fonctionnel envisagé, pas une disponibilité opérationnelle."
    },
    riski: {
      code: "RK / 04", name: "QUALEXA Q-RISKI",
      lead: "Un espace prévu pour structurer l'identification, l'évaluation et la maîtrise des risques qualité.",
      features: ["Analyses de risques et matrices AMDEC", "Identification des dangers, causes et conséquences", "Évaluation de la criticité", "Définition des mesures de maîtrise", "Suivi des risques résiduels et réévaluations"],
      note: "Solution en préparation : les fonctionnalités présentées correspondent au périmètre envisagé."
    },
    clean: {
      code: "CL / 06", name: "QUALEXA Q-CLEAN",
      lead: "Un espace prévu pour accompagner la préparation, la documentation et le suivi des activités de validation du nettoyage.",
      features: ["Évaluation des risques et justification du worst-case", "Définition des familles d'équipements", "Préparation et suivi des protocoles", "Traçabilité des prélèvements et méthodes analytiques", "Calcul et évaluation des limites", "Consolidation des résultats et rapports"],
      note: "Solution en préparation. Les limites de nettoyage doivent être établies et justifiées selon les données scientifiques et exigences applicables au site."
    },
    academy: {
      code: "QA / 05", name: "QUALEXA Q-ACADEMIE",
      lead: "Une plateforme de formation spécialisée dans l'assurance qualité, le management de la qualité et les pratiques pharmaceutiques.",
      features: ["Parcours de formation structurés par thématique", "Leçons détaillées et ressources pédagogiques", "Études de cas et exercices interactifs", "Quiz avec corrections expliquées", "Suivi de progression et compétences", "Échanges pédagogiques associés aux leçons"],
      note: "Parcours accessibles selon les habilitations attribuées par l'administrateur. Les échanges pédagogiques sont en mode local de développement et ne sont pas encore partagés entre comptes."
    },
    network: {
      code: "NW / 07", name: "QUALEXA Q-NETWORK",
      lead: "Un espace professionnel conçu pour connecter les acteurs, les expertises et les organisations de l'industrie pharmaceutique.",
      features: ["Profils professionnels et espaces entreprises", "Annuaire des professionnels et organisations", "Présentation des expertises et compétences", "Mise en relation entre acteurs du secteur", "Publication et consultation d'opportunités"],
      note: "Solution en développement. La disponibilité des espaces et fonctions dépendra des habilitations et des services activés."
    }
  };
  const title = modal.querySelector("#solutionOverviewTitle");
  const lead = modal.querySelector("#solutionOverviewLead");
  const eyebrow = modal.querySelector("#solutionOverviewEyebrow");
  const mark = modal.querySelector("#solutionOverviewMark");
  const visualLabel = modal.querySelector("#solutionOverviewVisualLabel");
  const features = modal.querySelector("#solutionOverviewFeatures");
  const note = modal.querySelector("#solutionOverviewNote");
  let lastTrigger = null;
  const close = () => {
    modal.classList.add("hidden");
    modal.setAttribute("aria-hidden", "true");
    document.body.classList.remove("qx-overview-open");
    lastTrigger?.focus();
  };
  document.addEventListener("click", event => {
    const trigger = event.target.closest("[data-open-solution-overview]");
    if (trigger) {
      const item = catalogue[trigger.dataset.openSolutionOverview];
      if (!item) return;
      lastTrigger = trigger;
      eyebrow.textContent = "SOLUTION / " + item.code;
      title.textContent = item.name;
      lead.textContent = item.lead;
      mark.textContent = item.code.split(" / ")[0];
      visualLabel.textContent = item.name.toLocaleUpperCase("fr-FR");
      features.replaceChildren(...item.features.map((feature, index) => {
        const article = document.createElement("article");
        const number = document.createElement("span"); number.textContent = String(index + 1).padStart(2, "0");
        const text = document.createElement("b"); text.textContent = feature;
        article.append(number, text);
        return article;
      }));
      note.textContent = item.note;
      modal.classList.remove("hidden");
      modal.setAttribute("aria-hidden", "false");
      document.body.classList.add("qx-overview-open");
      modal.querySelector("[data-close-solution-overview]")?.focus();
      return;
    }
    if (event.target.closest("[data-close-solution-overview]") || event.target === modal) close();
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !modal.classList.contains("hidden")) close();
  });
}

function renderModuleWorkspace() {
  // Hôte technique masqué : les boutons de la barre globale déclenchent les
  // routes métier existantes sans afficher un portail intermédiaire de Q-APP.
  let hub = document.querySelector("#qualexaModuleRouteHost .module-hub-main");
  if (!hub) {
    const host = document.createElement("section");
    host.id = "qualexaModuleRouteHost";
    host.className = "module-hub hidden";
    host.setAttribute("aria-hidden", "true");
    hub = document.createElement("main");
    hub.className = "module-hub-main";
    const routeGrid = document.createElement("div");
    routeGrid.className = "module-grid";
    hub.append(routeGrid);
    host.append(hub);
    document.body.append(host);
  }
  const grid = hub.querySelector(".module-grid");
  if (!grid || hub.dataset.modulePagesReady === "true") return;
  hub.dataset.modulePagesReady = "true";

  const modules = [
    ["elogbook", "EL / 01", "QUALEXA Q-LOGBOOK", "Registres électroniques, traçabilité des événements sur les équipements et suivi des opérations.", "EL"],
    ["devi", "DV / 02", "QUALEXA Q-DEVI", "Gestion des déviations, des plans d’action et du suivi CAPA dans un espace unique.", "DV"],
    ["core-admin", "CORE", "Administration CORE", "Comptes utilisateurs, entreprises, structures et habilitations communes à toutes les solutions.", "CORE"],
    ["riski", "RK / 04", "QUALEXA Q-RISKI", "Gestion des risques qualité.", "RK"],
    ["qa-academy", "QA / 05", "QUALEXA Q-ACADEMIE", "Plateforme spécialisée dans la formation en assurance qualité et management de la qualité.", "QA"],
    ["clean", "CL / 06", "QUALEXA Q-CLEAN", "Validation du nettoyage et suivi des projets.", "CL"],
    ["inspect", "QI / 08", "QUALEXA Q-INSPECT", "Création de check-lists, audits et inspections avec suivi des constats.", "QI"],
    ["network", "NW / 07", "QUALEXA Q-NETWORK", "Réseau professionnel international dédié à l’industrie pharmaceutique.", "NW"]
  ];

  grid.replaceChildren();
  grid.classList.add("qx-module-grid");
  for (const [id, code, name, description, icon] of modules) {
    const card = document.createElement("article");
    card.className = "module-card" + (["elogbook", "devi", "core-admin", "network", "qa-academy", "riski", "inspect"].includes(id) ? " module-card-active" : " module-card-disabled");
    const codeEl = document.createElement("div"); codeEl.className = "module-card-code"; codeEl.textContent = code;
    const iconEl = document.createElement("div"); iconEl.className = "module-card-icon"; iconEl.textContent = icon;
    const title = document.createElement("h2"); title.textContent = name;
    const desc = document.createElement("p"); desc.textContent = description;
    const button = document.createElement("button"); button.type = "button"; button.className = ["elogbook", "devi", "core-admin", "network", "qa-academy", "riski", "inspect"].includes(id) ? "primary" : "secondary"; button.dataset.openModule = id; button.textContent = id === "elogbook" ? "Accéder à QUALEXA Q-LOGBOOK →" : id === "core-admin" ? "Ouvrir Administration CORE →" : id === "devi" ? "Accéder à QUALEXA Q-DEVI →" : id === "network" ? "Accéder à QUALEXA Q-NETWORK →" : id === "qa-academy" ? "Accéder à QUALEXA Q-ACADEMIE →" : id === "riski" ? "Ouvrir QUALEXA Q-RISKI →" : id === "inspect" ? "Ouvrir QUALEXA Q-INSPECT →" : "Découvrir le module →";
    button.setAttribute("aria-label", button.textContent.replace(" →", ""));
    card.dataset.moduleId = id;
    const status = document.createElement("span"); status.className = "module-availability"; status.textContent = id === "elogbook" ? "Disponible · QUALEXA 10.02" : id === "devi" ? "Prototype fonctionnel · Développement" : id === "core-admin" ? "Socle commun QUALEXA" : id === "network" ? "V2.6.0 · Profils & messagerie" : id === "qa-academy" ? "V1.24.0 · 22 parcours de formation" : id === "riski" ? "V1.19 · Réexamens persistants et rapports" : id === "inspect" ? "Prototype fonctionnel · Développement" : "En cours de création";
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
      else { console.error("[QUALEXA] Le point d’entrée QUALEXA Q-LOGBOOK n’est pas exposé."); }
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
        message.textContent = "Accès refusé : ton compte ne dispose pas de l’habilitation d’accès à QUALEXA Q-DEVI. Demande à l’administrateur global de l’attribuer.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = document.getElementById("deviWorkspace");
      if (!workspace) { workspace = document.createElement("section"); workspace.id = "deviWorkspace"; workspace.className = "qx-module-fullscreen"; document.body.append(workspace); }
      workspace.scrollIntoView({ behavior: "instant", block: "start" });
      try {
        // Q-DEVI est chargé à la demande : une erreur dans ce module ne doit
        // jamais empêcher le portail, QUALEXA Q-LOGBOOK ou l'authentification de démarrer.
        const { mountDevi } = await import("./solutions/devi/devi-app.js?v=20261226-global-appbar-cleanup-04");
        mountDevi(workspace);
      } catch (error) {
        console.error("[QUALEXA Q-DEVI] Échec du chargement du module.", error);
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA Q-DEVI n’a pas pu être chargé. Le portail et les autres modules restent disponibles. Diagnostic local : " + String(error?.message || error || "Erreur inconnue");
        workspace.append(panel);
      }
      return;
    }
    if (id === "riski") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "riski")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : ton compte ne dispose pas de l’habilitation d’accès à QUALEXA Q-RISKI. Demande à l’administrateur global de l’attribuer.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = document.getElementById("riskiWorkspace");
      if (!workspace) {
        workspace = document.createElement("section");
        workspace.id = "riskiWorkspace";
        workspace.className = "qx-module-fullscreen";
        document.body.append(workspace);
      }
      workspace.replaceChildren();
      workspace.scrollIntoView({ behavior: "instant", block: "start" });
      try {
        const styleId = "qualexa-riski-style";
        if (!document.getElementById(styleId)) {
          const stylesheet = document.createElement("link");
          stylesheet.id = styleId;
          stylesheet.rel = "stylesheet";
          stylesheet.href = "./src/solutions/riski/riski.css?v=1.22.0";
          document.head.append(stylesheet);
        }
        const { mountQRiski } = await import("./solutions/riski/riski-app.js?v=1.22.0");
        mountQRiski(workspace, { user });
      } catch (error) {
        console.error("[QUALEXA Q-RISKI] Échec du chargement du module.", error);
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA Q-RISKI n’a pas pu être chargé. Les autres modules restent disponibles.";
        const diagnostic = document.createElement("details");
        const summary = document.createElement("summary");
        summary.textContent = "Afficher le détail technique";
        const diagnosticText = document.createElement("pre");
        diagnosticText.textContent = [error?.name || "Erreur", error?.message || String(error)].join(": ");
        diagnostic.append(summary, diagnosticText);
        workspace.append(panel, diagnostic);
      }
      return;
    }
    if (id === "inspect") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "inspect")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : ton compte ne dispose pas de l’habilitation Q-INSPECT. Demande à l’administrateur de l’attribuer.";
        detail.replaceChildren(message); grid.classList.add("hidden"); detail.classList.remove("hidden"); return;
      }
      grid.classList.add("hidden"); detail.classList.add("hidden");
      let workspace = document.getElementById("inspectWorkspace");
      if (!workspace) { workspace = document.createElement("section"); workspace.id = "inspectWorkspace"; workspace.className = "qx-module-fullscreen"; document.body.append(workspace); }
      workspace.replaceChildren(); workspace.scrollIntoView({behavior:"instant",block:"start"});
      try {
        const styleId = "qualexa-inspect-style";
        if (!document.getElementById(styleId)) {
          const stylesheet = document.createElement("link"); stylesheet.id = styleId; stylesheet.rel = "stylesheet";
          stylesheet.href = "./src/solutions/inspect/inspect.css?v=0.2.0"; document.head.append(stylesheet);
        }
        const { mountQInspect } = await import("./solutions/inspect/inspect-app.js?v=20261226-global-appbar-cleanup-04");
        mountQInspect(workspace,{user});
      } catch(error) {
        console.error("[QUALEXA Q-INSPECT] Échec du chargement du module.",error);
        workspace.replaceChildren();
        const message=document.createElement("p"); message.className="local-mode-banner"; message.setAttribute("role","alert");
        message.textContent="QUALEXA Q-INSPECT n’a pas pu être chargé. Les autres solutions restent disponibles.";
        workspace.append(message);
      }
      return;
    }
    if (id === "qa-academy") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "qa-academy")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : l’administrateur doit attribuer l’habilitation QUALEXA Q-ACADEMIE à ton compte.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = document.getElementById("qaAcademyWorkspace");
      if (!workspace) {
        workspace = document.createElement("section");
        workspace.id = "qaAcademyWorkspace";
        workspace.className = "qx-module-fullscreen";
        document.body.append(workspace);
      }
      workspace.replaceChildren();
      workspace.scrollIntoView({ behavior: "smooth", block: "start" });
      try {
        const styleId = "qualexa-qa-academy-style";
        if (!document.getElementById(styleId)) {
          const stylesheet = document.createElement("link");
          stylesheet.id = styleId;
          stylesheet.rel = "stylesheet";
          stylesheet.href = "./src/solutions/qa-academy/qa-academy.css?v=20261222-1";
          document.head.append(stylesheet);
        }
        const { mountQaAcademy } = await import("./solutions/qa-academy/qa-academy-app.js?v=20261222-1");
        mountQaAcademy(workspace, { user });
      } catch (error) {
        console.error("[QUALEXA Q-ACADEMIE] Échec du chargement du module.", {
          version: "1.24.0",
          name: error?.name || "Erreur inconnue",
          message: error?.message || String(error),
          stack: error?.stack || null
        });
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA Q-ACADEMIE n’a pas pu être chargé. Les autres modules restent disponibles.";
        // En développement, afficher le motif technique évite de masquer
        // une erreur d'import ou de montage derrière un message générique.
        const diagnostic = document.createElement("details");
        diagnostic.className = "qxa-load-diagnostic";
        const summary = document.createElement("summary");
        summary.textContent = "Afficher le détail technique";
        const diagnosticText = document.createElement("pre");
        diagnosticText.textContent = [error?.name || "Erreur", error?.message || String(error)].join(": ");
        diagnostic.append(summary, diagnosticText);
        workspace.append(panel, diagnostic);
      }
      return;
    }
    if (id === "network") {
      const user = window.QUALEXA_CORE_CONTEXT?.()?.user;
      if (!window.QUALEXA_MODULE_ACCESS?.hasAccess(user, "network")) {
        const message = document.createElement("p");
        message.className = "local-mode-banner";
        message.setAttribute("role", "alert");
        message.textContent = "Accès refusé : l’administrateur doit attribuer l’habilitation QUALEXA Q-NETWORK à ton compte.";
        detail.replaceChildren(message);
        grid.classList.add("hidden");
        detail.classList.remove("hidden");
        return;
      }
      grid.classList.add("hidden");
      detail.classList.add("hidden");
      let workspace = document.getElementById("networkWorkspace");
      if (!workspace) {
        workspace = document.createElement("section");
        workspace.id = "networkWorkspace";
        workspace.className = "qx-module-fullscreen";
        document.body.append(workspace);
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
          stylesheet.href = "./src/solutions/network/network.css?v=20261222-1";
          document.head.append(stylesheet);
        }
        // Q-NETWORK est chargé à la demande afin de ne pas alourdir le démarrage des autres solutions.
        const { mountNetwork } = await import("./solutions/network/network-app.js?v=20261222-1");
        mountNetwork(workspace);
      } catch (error) {
        console.error("[QUALEXA Q-NETWORK] Échec du chargement du module.", error);
        workspace.replaceChildren();
        const panel = document.createElement("div");
        panel.className = "local-mode-banner";
        panel.setAttribute("role", "alert");
        panel.textContent = "QUALEXA Q-NETWORK n’a pas pu être chargé. Les autres solutions restent disponibles.";
        const diagnostic = document.createElement("details");
        diagnostic.className = "qxn-load-diagnostic";
        const summary = document.createElement("summary");
        summary.textContent = "Afficher le détail technique";
        const diagnosticText = document.createElement("pre");
        diagnosticText.textContent = [error?.name || "Erreur", error?.message || String(error)].join(": ");
        diagnostic.append(summary, diagnosticText);
        workspace.append(panel, diagnostic);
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
    heading.append(tag, title, status);
    detail.replaceChildren(heading, summary, listTitle, list, note);
    grid.classList.add("hidden");
    detail.classList.remove("hidden");
    document.getElementById("qualexaModuleRouteHost")?.classList.remove("hidden");
    document.getElementById("qualexaModuleRouteHost")?.setAttribute("aria-hidden", "false");
    document.dispatchEvent(new Event("qualexa:module-navigation-request"));
    detail.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}


/** Administration centrale CORE V2.3.0 — interface globale, sans stockage local. */
function setupCoreAdminWorkspace() {
  const root=document.getElementById("coreAdminView");
  if(!root||root.dataset.coreAdminV23==="true") return;
  root.dataset.coreAdminV23="true";
  const main=root.querySelector(".module-hub-main");
  if(!main) return;
  const legacyPage=main.querySelector("#usersPage");
  if(legacyPage) legacyPage.classList.add("hidden");
  main.innerHTML=`
    <div class="core-admin-shell">
      <div class="core-admin-heading"><div><span class="section-tag">CORE / ADMINISTRATION CENTRALE · V2.3.0</span><h1>Administration QUALEXA</h1><p>Gouvernance centralisée des comptes, organisations, structures et habilitations.</p></div><span class="core-admin-mode" id="coreAdminMode">Vérification de la connexion…</span></div>
      <div class="core-admin-status" id="coreAdminStatus" role="status" aria-live="polite">Vérification du service d’administration CORE…</div>
      <div class="core-admin-layout">
       <aside class="core-admin-sidebar">
        <div class="core-admin-sidebar-label">PILOTAGE</div>
        <nav class="core-admin-tabs" aria-label="Sections d'administration">
         <button type="button" class="active" data-admin-tab="overview"><span>⌂</span>Vue générale</button>
         <div class="core-admin-sidebar-label">ORGANISATION</div>
         <button type="button" data-admin-tab="accounts"><span>♙</span>Comptes</button>
         <button type="button" data-admin-tab="organizations"><span>▦</span>Entreprises</button>
         <button type="button" data-admin-tab="structures"><span>⌖</span>Sites & structures</button>
         <div class="core-admin-sidebar-label">GOUVERNANCE</div>
         <button type="button" data-admin-tab="access"><span>◇</span>Rôles & accès</button>
         <button type="button" data-admin-tab="audit"><span>≋</span>Journal d'audit</button>
        </nav>
        <div class="core-admin-sidebar-foot"><span class="core-admin-sidebar-dot"></span><span>CORE · Référentiel central</span></div>
       </aside>
       <div class="core-admin-content">
        <div class="core-admin-contextbar"><span>ESPACE D'ADMINISTRATION</span><span>Identités · Organisations · Habilitations</span></div>
        <div class="core-admin-panels">
      <section class="core-admin-panel" data-admin-panel="overview">
        <div class="core-admin-kpis"><article><span>Comptes utilisateurs</span><strong id="coreAdminAccountCount">—</strong><small>Comptes CORE</small></article><article><span>Organisations</span><strong id="coreAdminOrgCount">—</strong><small>Référentiel central</small></article><article><span>Structures</span><strong id="coreAdminStructureCount">—</strong><small>Unités organisationnelles</small></article><article><span>Accès modules</span><strong id="coreAdminAccessCount">—</strong><small>Habilitations attribuées</small></article></div>
        <div class="core-admin-columns"><article class="core-admin-card"><h2>Gouvernance des comptes</h2><p>Créer et administrer une identité QUALEXA unique. Les comptes sont attribués par l’administrateur global ; aucune inscription autonome n’est proposée.</p><button type="button" class="primary" data-admin-tab-link="accounts" disabled>Gérer les comptes</button></article><article class="core-admin-card"><h2>Accès aux solutions</h2><p>Attribuer individuellement les modules autorisés. L’accès à un module ne confère pas automatiquement ses rôles métier.</p><button type="button" class="secondary" data-admin-tab-link="access" disabled>Gérer les habilitations</button></article></div>
        <div class="core-admin-overview-grid">
         <article class="core-admin-card core-admin-activity"><div class="core-admin-card-heading"><div><span class="core-admin-eyebrow">SURVEILLANCE</span><h2>Activité récente</h2></div><span class="core-admin-live-indicator">● EN ATTENTE</span></div><div class="core-admin-empty-state"><span class="core-admin-empty-icon">≋</span><strong>Journal d'activité non disponible</strong><p>Les événements apparaîtront ici lorsque le flux d'audit serveur sera raccordé.</p><button type="button" class="secondary" data-admin-tab-link="audit">Consulter le journal</button></div></article>
         <article class="core-admin-card core-admin-security"><div class="core-admin-card-heading"><div><span class="core-admin-eyebrow">CONTRÔLE DES ACCÈS</span><h2>État de sécurité</h2></div><span class="core-admin-security-badge">À vérifier</span></div><ul class="core-admin-security-list"><li><span>Authentification</span><b>Session CORE requise</b></li><li><span>Permissions</span><b>Contrôle serveur requis</b></li><li><span>Traçabilité GMP</span><b>Journal serveur attendu</b></li></ul><p class="core-admin-note">Aucun indicateur de conformité n'est calculé tant que les contrôles et événements réels ne sont pas disponibles.</p></article>
        </div>
      </section>
      <section class="core-admin-panel hidden" data-admin-panel="accounts"><div class="core-admin-section-head"><div><h2>Comptes QUALEXA</h2><p>Identité, coordonnées officielles, organisation et statut du compte.</p></div><button type="button" class="primary" id="coreAdminCreateAccount" disabled>+ Créer un compte</button></div><div class="core-admin-filters"><input id="coreAdminAccountSearch" type="search" placeholder="Rechercher un nom, identifiant ou e-mail" disabled><select id="coreAdminAccountStatus" disabled><option value="all">Tous les statuts</option><option value="active">Actifs</option><option value="suspended">Suspendus</option><option value="disabled">Désactivés</option></select></div><div id="coreAdminAccountsTable" class="table-wrap core-admin-table"><p class="muted">Les comptes seront affichés depuis le repository CORE sécurisé.</p></div></section>
      <section class="core-admin-panel hidden" data-admin-panel="organizations"><div class="core-admin-section-head"><div><h2>Organisations</h2><p>Référentiel des entreprises rattachées à QUALEXA.</p></div><button type="button" class="primary" id="coreAdminCreateOrg" disabled>+ Ajouter une organisation</button></div><div id="coreAdminOrganizationsTable" class="table-wrap core-admin-table"><p class="muted">Les organisations seront chargées depuis CORE.</p></div></section>
      <section class="core-admin-panel hidden" data-admin-panel="structures"><div class="core-admin-section-head"><div><h2>Structures organisationnelles</h2><p>Services, départements et unités associés à chaque organisation.</p></div><button type="button" class="primary" id="coreAdminCreateStructure" disabled>+ Ajouter une structure</button></div><div id="coreAdminStructuresTable" class="table-wrap core-admin-table"><p class="muted">Sélectionne une organisation après raccordement du service CORE.</p></div></section>
      <section class="core-admin-panel hidden" data-admin-panel="access"><div class="core-admin-section-head"><div><h2>Rôles et habilitations</h2><p>Un compte peut cumuler plusieurs rôles et accéder à plusieurs solutions.</p></div></div><div class="core-admin-access-grid"><article><h3>Solutions QUALEXA</h3><ul><li>QUALEXA Q-LOGBOOK</li><li>QUALEXA Q-DEVI</li><li>CAPA</li><li>QUALEXA Q-RISKI</li><li>QUALEXA Q-CLEAN</li><li>QUALEXA Q-ACADEMIE</li><li>QUALEXA Q-NETWORK</li></ul></article><article><h3>Principes d'attribution</h3><ul><li>Attribution explicite par l’administrateur global.</li><li>Rôles multiples autorisés.</li><li>Les permissions effectives sont vérifiées côté serveur.</li><li>Une fiche Q-NETWORK ne constitue pas un compte.</li></ul></article></div><div id="coreAdminAccessTable" class="table-wrap core-admin-table"><p class="muted">Les habilitations seront consultables depuis CORE.</p></div></section>
      <section class="core-admin-panel hidden" data-admin-panel="audit"><div class="core-admin-section-head"><div><h2>Journal d’administration</h2><p>Traçabilité des créations, modifications, changements de statut et habilitations.</p></div></div><div id="coreAdminAuditTable" class="table-wrap core-admin-table"><p class="muted">Les événements d’audit seront fournis par le repository serveur.</p></div></section>
        </div>
        <div class="core-admin-footer"><span>QUALEXA CORE · Source de vérité des identités et habilitations</span><button type="button" class="secondary" id="coreAdminRefresh" disabled>Actualiser les données</button></div>
       </div>
      </div>
    </div>`;
  const tabs=[...main.querySelectorAll("[data-admin-tab]")];
  function selectTab(name){
    tabs.forEach(b=>b.classList.toggle("active",b.dataset.adminTab===name));
    main.querySelectorAll("[data-admin-panel]").forEach(p=>p.classList.toggle("hidden",p.dataset.adminPanel!==name));
  }
  tabs.forEach(b=>b.addEventListener("click",()=>selectTab(b.dataset.adminTab)));
  main.querySelectorAll("[data-admin-tab-link]").forEach(b=>b.addEventListener("click",()=>selectTab(b.dataset.adminTabLink)));
  const status=main.querySelector("#coreAdminStatus"),mode=main.querySelector("#coreAdminMode");
  const context=()=>window.QUALEXA_CORE_CONTEXT?.()||null;
  const roles=()=>{const u=context()?.user;return Array.isArray(u?.roles)?u.roles:[u?.role].filter(Boolean);};
  const admin=()=>!!context()?.user?.id&&roles().includes("global_admin");
  function setUnavailable(message){
    status.className="core-admin-status warning";status.textContent=message;
    mode.textContent="Service non raccordé";
    main.querySelectorAll("button:disabled,input:disabled,select:disabled").forEach(el=>{el.setAttribute("aria-disabled","true");});
  }
  function tableRows(container,headers,rows){
    const table=document.createElement("table");const thead=document.createElement("thead"),tr=document.createElement("tr");
    headers.forEach(label=>{const th=document.createElement("th");th.textContent=label;tr.append(th);});thead.append(tr);
    const tbody=document.createElement("tbody");
    rows.forEach(row=>{const line=document.createElement("tr");row.forEach(value=>{const td=document.createElement("td");td.textContent=String(value??"—");line.append(td);});tbody.append(line);});
    table.append(thead,tbody);container.replaceChildren(table);
  }
  async function loadDashboard(){
    if(!admin()){setUnavailable("Accès refusé : cette interface est réservée au rôle global_admin attribué par QUALEXA CORE.");return;}
    const api=window.QUALEXA_CORE_ADMIN_API;
    if(!api){setUnavailable("Le client HTTP CORE n’est pas initialisé. Les données administratives restent indisponibles.");return;}
    try{
      const [accounts,organizations]=await Promise.all([
        api.accounts.list({}, {page:1,pageSize:1}),
        api.organizations.list({page:1,pageSize:100})
      ]);
      const count=x=>Number(x?.total??x?.count??0);
      main.querySelector("#coreAdminAccountCount").textContent=count(accounts);
      main.querySelector("#coreAdminOrgCount").textContent=count(organizations);
      let structureCount=0;
      for(const organization of (organizations.items||[])){
        const structures=await api.structures.list(organization.id,{page:1,pageSize:1});
        structureCount+=count(structures);
      }
      main.querySelector("#coreAdminStructureCount").textContent=structureCount;
      main.querySelector("#coreAdminAccessCount").textContent="—";
      mode.textContent="API CORE disponible";
      status.className="core-admin-status success";status.textContent="Connexion à l’API d’administration CORE réussie. Les écritures restent indisponibles tant que les formulaires d’administration ne sont pas activés.";
      main.querySelector("#coreAdminRefresh").disabled=false;
    }catch(error){setUnavailable(error.status===401?"Session expirée : reconnecte-toi pour accéder à l’administration CORE.":error.status===403?"Accès refusé par le serveur : le rôle global_admin est requis.":"L’API d’administration CORE n’est pas encore montée ou la base n’est pas raccordée. Aucune donnée locale n’est utilisée.");console.error("[CORE ADMIN] Dashboard load failed",error);}
  }
  main.querySelector("#coreAdminRefresh").addEventListener("click",loadDashboard);
  window.QUALEXA_CORE_ADMIN=Object.freeze({open(){
    if(!admin()){setUnavailable("Accès refusé : seul l’administrateur global peut ouvrir cette interface.");return false;}
    document.getElementById("landingView")?.classList.add("hidden");
    document.getElementById("loginView")?.classList.add("hidden");
    document.getElementById("appView")?.classList.add("hidden");
    root.classList.remove("hidden");
    const user=context()?.user||{};const name=[user.firstName,user.lastName].filter(Boolean).join(" ")||user.full_name||user.username||"Administrateur";
    const label=root.querySelector("#coreAdminUserName");if(label)label.textContent=name;
    selectTab("overview");loadDashboard();return true;
  }});
  setUnavailable("Le service d’administration CORE n’est pas encore raccordé.");
}

/** Sélecteur d’applications : n’affiche que les modules attribués au compte CORE. */
function setupCoreAppSwitcher() {
 const moduleAccess=window.QUALEXA_MODULE_ACCESS;
 const items=[
  ["elogbook","Q-LOGBOOK","Registres et opérations"],
  ["devi","Q-DEVI","Déviations et investigations"],
  ["network","Q-NETWORK","Réseau professionnel"],
  ["clean","Q-CLEAN","Validation du nettoyage"],
  ["riski","Q-RISKI","Gestion des risques"],
  ["inspect","Q-INSPECT","Audits, inspections et check-lists"],
  ["capa","CAPA","Actions correctives et préventives"]
 ];
 const canOpen=id=>{
  if(id==="elogbook") return true;
  const user=window.QUALEXA_CORE_CONTEXT?.()?.user;
  return Boolean(user&&moduleAccess?.hasAccess(user,id));
 };
 let consultingMode=false;
 let authenticatedHomeMode=false;
 const canManageCore=()=>{
  const user=window.QUALEXA_CORE_CONTEXT?.()?.user;
  const roles=Array.isArray(user?.roles)?user.roles:[user?.role].filter(Boolean);
  return roles.includes("global_admin")||roles.includes("structure_moderator");
 };
 const bar=document.createElement("nav");
 bar.className="qx-global-appbar";
 bar.id="qualexaGlobalAppbar";
 bar.setAttribute("aria-label","Navigation globale QUALEXA");
 bar.innerHTML='<div class="qx-global-apps" aria-label="Solutions qualité Q-APP autorisées"></div><div class="qx-global-enterprise-wrap"><button type="button" class="qx-global-enterprise" data-qualexa-enterprise aria-expanded="false" aria-controls="qualexaEnterprisePanel" title="Ouvrir le référentiel central de l’entreprise"><span class="qx-enterprise-symbol" aria-hidden="true">▦</span><span class="qx-enterprise-copy"><small>ENTREPRISE</small><strong data-enterprise-name>Mon entreprise</strong></span><span class="qx-enterprise-chevron" aria-hidden="true">⌄</span></button></div><div class="qx-global-consulting-wrap"><button type="button" class="qx-global-consulting" data-qualexa-consulting title="Découvrir les services de conseil QUALEXA"><span aria-hidden="true">✧</span><small>Qualexa Conseil</small></button></div><div class="qx-global-academy-wrap"><button type="button" class="qx-global-academy" data-qualexa-academy title="Accéder au service Formation Q-Académie"><span aria-hidden="true">✦</span><small>Q-Académie</small></button></div><div class="qx-global-core-wrap"><button type="button" class="qx-global-core" data-qualexa-core title="Administration des comptes et habilitations QUALEXA"><span aria-hidden="true">⚙</span><small>Q-CORE</small></button></div><div class="qx-global-actions"><button type="button" class="qx-global-action qx-global-home" data-qualexa-home title="Accueil QUALEXA" aria-label="Retour à l’accueil QUALEXA"><span aria-hidden="true">⌂</span><small>Accueil</small></button><button type="button" class="qx-global-action" data-open-core-account title="Mon compte" aria-label="Mon compte QUALEXA"><span aria-hidden="true">◉</span><small>Compte</small></button><button type="button" class="qx-global-action qx-global-logout" data-qualexa-logout title="Déconnexion" aria-label="Déconnexion"><span aria-hidden="true">↗</span><small>Quitter</small></button></div>';
 document.body.append(bar);

 // QUALEXA CORE — Enterprise Hub partagé : affichage du contexte entreprise
 // et navigation vers les futurs référentiels centraux, sans créer de données fictives.
 const enterpriseButton=bar.querySelector("[data-qualexa-enterprise]");
 const enterprisePanel=document.createElement("section");
 enterprisePanel.id="qualexaEnterprisePanel";
 enterprisePanel.className="qx-enterprise-panel";
 enterprisePanel.hidden=true;
 enterprisePanel.setAttribute("aria-label","Enterprise Hub QUALEXA CORE");
 enterprisePanel.innerHTML=`
  <div class="qx-enterprise-panel-head">
   <div><span class="qx-enterprise-kicker">QUALEXA CORE / MASTER DATA</span><h2>Enterprise Hub</h2><p>Le point d’accès commun aux référentiels de votre entreprise.</p></div>
   <button type="button" class="qx-enterprise-close" data-enterprise-close aria-label="Fermer le panneau">×</button>
  </div>
  <div class="qx-enterprise-context">
   <span class="qx-enterprise-context-icon" aria-hidden="true">▦</span>
   <div><small>ENTREPRISE ACTIVE</small><strong data-enterprise-panel-name>Mon entreprise</strong><span data-enterprise-panel-scope>Périmètre de travail selon vos habilitations</span></div>
  </div>
  <div class="qx-enterprise-layout">
   <nav class="qx-enterprise-categories" aria-label="Référentiels de l’entreprise">
    <span class="qx-enterprise-group-label">ORGANISATION</span>
    <button type="button" class="qx-enterprise-category is-active" data-enterprise-category="overview"><span>⌂</span><span>Vue générale</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="sites"><span>⌖</span><span>Sites & structures</span><i>CORE</i></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="users" data-enterprise-admin-only hidden><span>♙</span><span>Utilisateurs & accès</span><i>ADMIN</i></button>
    <span class="qx-enterprise-group-label">RÉFÉRENTIELS INDUSTRIELS</span>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="equipment"><span>⚙</span><span>Équipements</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="products"><span>◇</span><span>Produits</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="batches"><span>▤</span><span>Lots</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="materials"><span>⚗</span><span>Matières premières</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="packaging"><span>▣</span><span>Articles de conditionnement</span></button>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="other"><span>＋</span><span>Autres articles</span></button>
    <span class="qx-enterprise-group-label">EXTENSIBILITÉ</span>
    <button type="button" class="qx-enterprise-category" data-enterprise-category="extensions"><span>✧</span><span>Autres référentiels</span><i>+</i></button>
   </nav>
   <div class="qx-enterprise-detail" aria-live="polite">
    <span class="qx-enterprise-detail-tag">CENTRAL MASTER DATA</span>
    <h3 data-enterprise-detail-title>Vue générale</h3>
    <p data-enterprise-detail-description>Un référentiel unique pour fiabiliser les données utilisées par les applications QUALEXA.</p>
    <div class="qx-enterprise-feature-grid" data-enterprise-feature-grid></div>
    <div class="qx-enterprise-notice"><span aria-hidden="true">◇</span><p data-enterprise-detail-note>Les référentiels seront raccordés progressivement aux modules. Aucune donnée métier existante n’est déplacée ou remplacée à cette étape.</p></div>
   </div>
  </div>
  <div class="qx-enterprise-panel-foot"><span><b>QUALEXA CORE</b> · Référentiel central évolutif</span><span>Accès soumis aux habilitations</span></div>`;
 document.body.append(enterprisePanel);
 const enterpriseCategories={
  overview:{title:"Vue générale",description:"Un point de référence commun pour l’organisation, les ressources et les données industrielles de l’entreprise.",features:[["01","Entreprise & organisation"],["02","Référentiels industriels"],["03","Relations entre les données"],["04","Historique & gouvernance"]],note:"Le tableau de bord sera alimenté par les référentiels centraux une fois leurs services de données raccordés."},
  sites:{title:"Sites & structures",description:"Chaque site est rattaché à une seule entreprise. Les collaborateurs ne voient que les sites qui leur sont attribués ; les AQ peuvent recevoir plusieurs affectations.",features:[["S","Sites de l’entreprise"],["USR","Affectations utilisateurs"],["RLS","Isolation en base"],["↔","Structures rattachées"]],note:"Les sites sont enregistrés dans Neon avec une clé entreprise/site. Les accès multi-sites sont attribués explicitement par l’administration de l’entreprise."},
  users:{title:"Utilisateurs & accès",description:"Consultez les collaborateurs de cette entreprise et attribuez à chacun ses sites autorisés ainsi que ses droits de création et de modification.",features:[["USR","Comptes de l’entreprise"],["SITE","Affectations par site"],["APP","Accès aux applications"],["AUD","Historique des habilitations"]],note:"Les affectations de sites sont stockées séparément des rôles. Un utilisateur AQ peut être autorisé sur plusieurs sites sans élargir l’accès des autres collaborateurs."},
  equipment:{title:"Équipements",description:"Référentiel des équipements de production, de laboratoire, de contrôle, de métrologie et des utilités.",features:[["EQ","Identification & caractéristiques"],["Q","Qualification & statut"],["M","Maintenance"],["↔","Lots, opérations & déviations"]],note:"Les registres historiques Q-LOGBOOK restent en place. Leur raccordement au référentiel CORE sera réalisé après vérification des données et des identifiants existants."},
  products:{title:"Produits",description:"Référentiel des produits finis, intermédiaires et autres produits, partagé entre les sites autorisés.",features:[["P","Identification produit"],["SITE","Sites autorisés"],["DOC","Spécifications & documents"],["↔","Lots & procédés"]],note:"La fiche produit centrale devra être distincte des paramètres propres à chaque site et des enregistrements de fabrication."},
  batches:{title:"Lots",description:"Traçabilité des lots de fabrication, de conditionnement et des lots associés aux matières premières.",features:[["LOT","Identité et statut"],["SITE","Entreprise & site"],["H","Historique de fabrication"],["↔","Consommations & événements qualité"]],note:"Un lot devra être lié à une entreprise et à son site de fabrication. Son identifiant technique sera distinct du numéro de lot affiché."},
  materials:{title:"Matières premières",description:"Références des matières premières, avec une distinction entre la matière, le lot fournisseur, le lot interne reçu et sa consommation.",features:[["MP","Fiche matière"],["SUP","Fournisseurs"],["LOT","Lots réceptionnés"],["↔","Consommation par lot fabriqué"]],note:"Les mouvements et consommations seront conservés dans leurs processus métier ; CORE fournira les identifiants de référence."},
  packaging:{title:"Articles de conditionnement",description:"Références des articles primaires, secondaires et tertiaires utilisés dans les opérations de conditionnement.",features:[["AC","Fiche article"],["SUP","Lots fournisseur"],["SPEC","Spécifications"],["↔","Lots conditionnés"]],note:"La traçabilité distinguera la référence article du lot fournisseur réellement utilisé."},
  other:{title:"Autres articles",description:"Un espace extensible pour les consommables, pièces détachées et autres références utiles aux processus de l’entreprise.",features:[["C","Consommables"],["P","Pièces détachées"],["S","Fournitures"],["＋","Types complémentaires"]],note:"Les catégories personnalisées seront encadrées par des règles de champs, de validation et de permissions."},
  extensions:{title:"Autres référentiels",description:"Ajoutez progressivement de nouvelles familles de données sans reconstruire l’architecture de la plateforme.",features:[["＋","Catégories personnalisées"],["Aa","Champs configurables"],["✓","Règles de validation"],["↔","Relations autorisées"]],note:"Les référentiels GMP fondamentaux conserveront des modèles métier contrôlés ; les extensions ne pourront pas contourner les règles de sécurité ou d’audit."}
 };
 // L'accès au référentiel entreprise est partagé par tous les comptes rattachés.
 // Seule la rubrique de gestion des utilisateurs est réservée aux rôles de gouvernance
 // de l'entreprise ; structure_moderator est le rôle entreprise utilisé par le runtime.
 const canManageEnterpriseUsers=()=>{
  const user=window.QUALEXA_CORE_CONTEXT?.()?.user||{};
  const roles=Array.isArray(user.roles)?user.roles:[user.role].filter(Boolean);
  return roles.includes("global_admin")||roles.includes("structure_moderator");
 };
 const renderEnterpriseCategory=(key)=>{
  if(key==="users"&&!canManageEnterpriseUsers())key="overview";
  const model=enterpriseCategories[key]||enterpriseCategories.overview;
  enterprisePanel.querySelectorAll("[data-enterprise-category]").forEach(button=>button.classList.toggle("is-active",button.dataset.enterpriseCategory===key));
  enterprisePanel.querySelector("[data-enterprise-detail-title]").textContent=model.title;
  enterprisePanel.querySelector("[data-enterprise-detail-description]").textContent=model.description;
  enterprisePanel.querySelector("[data-enterprise-detail-note]").textContent=model.note;
  const grid=enterprisePanel.querySelector("[data-enterprise-feature-grid]");
  grid.replaceChildren();
  if(key==="sites"){renderEnterpriseSites(grid);return;}
  if(["equipment","products","batches","materials","packaging","other"].includes(key)){
   renderEnterpriseRecords(key,grid);
   return;
  }
  model.features.forEach(([code,label])=>{
   const card=document.createElement("div");card.className="qx-enterprise-feature";
   const mark=document.createElement("span");mark.textContent=code;
   const caption=document.createElement("strong");caption.textContent=label;
   card.append(mark,caption);grid.append(card);
  });
  if(key==="users")renderCompanyUsers(grid);
 };
 const renderEnterpriseSites=async grid=>{
  const api=window.QUALEXA_ENTERPRISE_DATA;
  grid.replaceChildren();
  const toolbar=document.createElement("div");toolbar.className="qx-enterprise-record-toolbar";
  const count=document.createElement("span");count.className="qx-enterprise-record-count";count.textContent="Chargement des sites…";toolbar.append(count);
  if(canManageEnterpriseUsers()){
   const add=document.createElement("button");add.type="button";add.className="qx-enterprise-add-button";add.textContent="+ Ajouter un site";add.addEventListener("click",()=>openEnterpriseSiteDialog());toolbar.append(add);
  }
  grid.append(toolbar);
  try{
   const sites=await api.listSites();
   count.textContent=sites.length+" site(s) dans votre périmètre";
   if(!sites.length){
    const empty=document.createElement("div");empty.className="qx-enterprise-record-empty";
    empty.innerHTML='<span aria-hidden="true">⌖</span><strong>Aucun site disponible</strong><p>Un administrateur de l’entreprise peut créer un site et vous attribuer son accès.</p>';
    grid.append(empty);return;
   }
   const wrap=document.createElement("div");wrap.className="qx-enterprise-record-table-wrap";
   const table=document.createElement("table");table.className="qx-enterprise-record-table";
   const head=document.createElement("thead"),headRow=document.createElement("tr");
   ["Code","Site","Statut",""].forEach(label=>{const th=document.createElement("th");th.scope="col";th.textContent=label;headRow.append(th);});head.append(headRow);
   const body=document.createElement("tbody");
   sites.forEach(site=>{
    const row=document.createElement("tr");
    [site.code||"—",site.name||"—",site.active===false?"Inactif":"Actif"].forEach((value,index)=>{const cell=document.createElement("td");cell.textContent=String(value);cell.setAttribute("data-label",["Code","Site","Statut"][index]);row.append(cell);});
    const actions=document.createElement("td");actions.setAttribute("data-label","Actions");
    if(canManageEnterpriseUsers()){const edit=document.createElement("button");edit.type="button";edit.className="qx-enterprise-edit-button";edit.textContent="Modifier";edit.addEventListener("click",()=>openEnterpriseSiteDialog(site));actions.append(edit);}
    else {const read=document.createElement("span");read.className="qx-enterprise-readonly-label";read.textContent="Consultation";actions.append(read);}
    row.append(actions);body.append(row);
   });
   table.append(head,body);wrap.append(table);grid.append(wrap);
  }catch(error){
   count.textContent=error.message||"Lecture des sites impossible.";count.classList.add("is-error");
  }
 };
 const openEnterpriseSiteDialog=(site=null)=>{
  if(!canManageEnterpriseUsers()){window.alert("La gestion des sites est réservée à l’administration de l’entreprise.");return;}
  const api=window.QUALEXA_ENTERPRISE_DATA;
  let dialog=enterprisePanel.querySelector("#qxEnterpriseSiteDialog");if(dialog)dialog.remove();
  dialog=document.createElement("dialog");dialog.id="qxEnterpriseSiteDialog";dialog.className="qx-enterprise-record-dialog";
  const safe=value=>String(value??"").replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;");
  dialog.innerHTML='<form method="dialog" class="qx-enterprise-record-form"><div class="qx-enterprise-record-form-head"><div><small>QUALEXA CORE / SITES</small><h3>'+(site?"Modifier le site":"Créer un site")+'</h3></div><button type="button" data-site-close aria-label="Fermer">×</button></div><div class="qx-enterprise-record-form-grid"><label class="qx-enterprise-form-field"><span>Code du site *</span><input name="code" required value="'+safe(site?.code)+'"></label><label class="qx-enterprise-form-field"><span>Nom du site *</span><input name="name" required value="'+safe(site?.name)+'"></label>'+(site?'<label class="qx-enterprise-form-field"><span>Statut</span><select name="active"><option value="true" '+(site.active!==false?"selected":"")+'>Actif</option><option value="false" '+(site.active===false?"selected":"")+'>Inactif</option></select></label>':"")+'</div><p class="qx-enterprise-form-hint">Le site sera créé dans l’entreprise affichée en haut de QUALEXA. Son identifiant d’entreprise ne pourra pas être modifié depuis cette fenêtre.</p><div class="qx-enterprise-record-form-actions"><button type="button" class="qx-enterprise-cancel-button" data-site-close>Annuler</button><button type="submit" class="qx-enterprise-save-button">Enregistrer</button></div></form>';
  enterprisePanel.append(dialog);
  dialog.querySelectorAll("[data-site-close]").forEach(button=>button.addEventListener("click",()=>dialog.close()));
  dialog.querySelector("form").addEventListener("submit",async event=>{
   event.preventDefault();const form=new FormData(event.currentTarget);
   const payload={code:String(form.get("code")||"").trim(),name:String(form.get("name")||"").trim()};
   if(site)payload.active=form.get("active")==="true";
   try{
    if(site)await api.updateSite(site.id,payload);else await api.createSite(payload);
    dialog.close();dialog.remove();renderEnterpriseCategory("sites");
   }catch(error){window.alert(error.message||"Enregistrement du site impossible.");}
  });
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
 };
 const renderCompanyUsers=async grid=>{
  grid.replaceChildren();
  const api=window.QUALEXA_ENTERPRISE_DATA;
  const loading=document.createElement("p");loading.className="qx-enterprise-users-state";loading.textContent="Chargement des collaborateurs…";grid.append(loading);
  try{
   const [users,sites]=await Promise.all([api?.listCompanyUsers?.()||[],api?.listSites?.()||[]]);
   grid.replaceChildren();
   const summary=document.createElement("p");summary.className="qx-enterprise-users-summary";summary.textContent=users.length+" compte(s) dans le périmètre autorisé";grid.append(summary);
   const matrixButton=document.createElement("button");matrixButton.type="button";matrixButton.className="qx-enterprise-add-button";matrixButton.textContent="Matrice des habilitations par rôle";matrixButton.addEventListener("click",()=>openEnterpriseRoleMatrixDialog());grid.append(matrixButton);
   if(!users.length){const empty=document.createElement("p");empty.className="qx-enterprise-users-state";empty.textContent="Aucun collaborateur trouvé dans votre périmètre.";grid.append(empty);return;}
   const table=document.createElement("table");table.className="qx-enterprise-users-table";
   const head=document.createElement("thead"),headRow=document.createElement("tr");
   ["Collaborateur","Identifiant","Structure","Rôles","Statut","Sites autorisés","Habilitations"].forEach(label=>{const th=document.createElement("th");th.scope="col";th.textContent=label;headRow.append(th);});
   head.append(headRow);const body=document.createElement("tbody");
   users.forEach(user=>{
    const row=document.createElement("tr");
    const roles=Array.isArray(user.roles)?user.roles:[user.role].filter(Boolean);
    const assignedSites=[...new Set([...(Array.isArray(user.site_ids)?user.site_ids:[]),user.site_id].filter(Boolean))];
    const values=[user.fullName||user.full_name||[user.firstName,user.lastName].filter(Boolean).join(" ")||"—",user.email||user.professional_email||user.username||"—",user.structureName||user.department||"—",roles.join(", ")||"—",user.active===false?"Désactivé":"Actif",assignedSites.length+" site(s)"];
    values.forEach((value,index)=>{const cell=document.createElement("td");cell.textContent=String(value);cell.setAttribute("data-label",["Collaborateur","Identifiant","Structure","Rôles","Statut","Sites autorisés"][index]);row.append(cell);});
    const actions=document.createElement("td");actions.setAttribute("data-label","Habilitations");
    const manage=document.createElement("button");manage.type="button";manage.className="qx-enterprise-edit-button";manage.textContent="Gérer les droits";manage.addEventListener("click",()=>openEnterprisePermissionsDialog(user));actions.append(manage);row.append(actions);
    body.append(row);
   });
   table.append(head,body);grid.append(table);
   const note=document.createElement("p");note.className="qx-enterprise-permission-note";note.textContent="Les droits de création et de modification sont attribués par catégorie. Les comptes standards ne peuvent pas modifier les habilitations d’autres utilisateurs.";grid.append(note);
  }catch(error){
   grid.replaceChildren();const state=document.createElement("p");state.className="qx-enterprise-users-state is-unavailable";
   state.textContent=error?.code==="FORBIDDEN"?"Accès refusé : votre compte ne dispose pas des droits de gestion de cette entreprise.":"La liste des utilisateurs n’est pas disponible dans cet environnement.";
   grid.append(state);
  }
 };
 const openEnterpriseRoleMatrixDialog=async()=>{
  const api=window.QUALEXA_ENTERPRISE_DATA;
  const roleLabels={
   collaborator:"Collaborateur",
   devi_investigator:"Investigateur déviation",
   devi_lead_investigator:"Responsable investigation",
   quality_assurance:"Assurance qualité (AQ)",
   structure_moderator:"Modérateur de structure",
   structure_verifier:"Vérificateur de structure"
  };
  const categories=Object.entries(enterpriseRecordLabels);
  let current=[];
  try{current=await api.listRolePermissions();}catch(error){window.alert(error.message||"Impossible de charger la matrice des rôles.");return;}
  let dialog=enterprisePanel.querySelector("#qxEnterpriseRoleMatrixDialog");if(dialog)dialog.remove();
  dialog=document.createElement("dialog");dialog.id="qxEnterpriseRoleMatrixDialog";dialog.className="qx-enterprise-record-dialog";
  const roleOptions=Object.entries(roleLabels).map(([code,label])=>'<option value="'+code+'">'+label+'</option>').join("");
  dialog.innerHTML='<form method="dialog" class="qx-enterprise-record-form"><div class="qx-enterprise-record-form-head"><div><small>QUALEXA CORE / MATRICE DES HABILITATIONS</small><h3>Autorisations par rôle</h3><p>Définir les droits de création et de modification des référentiels.</p></div><button type="button" data-role-matrix-close aria-label="Fermer">×</button></div><label class="qx-enterprise-form-field"><span>Rôle à configurer</span><select name="role">'+roleOptions+'</select></label><div class="qx-enterprise-permission-editor" data-role-matrix-rows></div><p class="qx-enterprise-form-hint">Les droits sont appliqués dans l’entreprise active. Une autorisation individuelle enregistrée sur un collaborateur remplace les droits de son rôle pour la catégorie concernée. Les droits non configurés restent refusés.</p><div class="qx-enterprise-record-form-actions"><button type="button" class="qx-enterprise-cancel-button" data-role-matrix-close>Fermer</button><button type="submit" class="qx-enterprise-save-button">Enregistrer la matrice</button></div></form>';
  enterprisePanel.append(dialog);
  const form=dialog.querySelector("form"),select=form.elements.role,host=dialog.querySelector("[data-role-matrix-rows]");
  const renderRows=()=>{
   const role=select.value;
   host.innerHTML=categories.map(([key,model])=>{
    const rights=current.find(item=>item.role_code===role&&item.category===key)||{};
    return '<div class="qx-enterprise-permission-row"><strong>'+model.title+'</strong><label><input type="checkbox" name="'+key+'_create" '+(rights.can_create===true?"checked":"")+'> Création</label><label><input type="checkbox" name="'+key+'_update" '+(rights.can_update===true?"checked":"")+'> Modification</label></div>';
   }).join("");
  };
  select.addEventListener("change",renderRows);renderRows();
  dialog.querySelectorAll("[data-role-matrix-close]").forEach(button=>button.addEventListener("click",()=>dialog.close()));
  form.addEventListener("submit",async event=>{
   event.preventDefault();const role=select.value,data=new FormData(form);
   const rights=categories.map(([key])=>({category:key,create:data.has(key+"_create"),update:data.has(key+"_update")}));
   const submit=form.querySelector('[type="submit"]');submit.disabled=true;submit.textContent="Enregistrement…";
   try{
    for(const item of rights)await api.setRolePermissions(role,item.category,item);
    current=current.filter(item=>item.role_code!==role).concat(rights.map(item=>({role_code:role,category:item.category,can_create:item.create,can_update:item.update})));
    dialog.close();dialog.remove();
    window.alert("Matrice enregistrée pour le rôle : "+roleLabels[role]+".");
   }catch(error){window.alert(error.message||"Enregistrement de la matrice impossible.");submit.disabled=false;submit.textContent="Enregistrer la matrice";}
  });
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
 };
 const openEnterprisePermissionsDialog=async user=>{
  const api=window.QUALEXA_ENTERPRISE_DATA;
  let availableSites=[];
  try{availableSites=await api.listSites();}catch(error){window.alert(error.message||"Impossible de charger les sites autorisés.");return;}
  const roles=Array.isArray(user.roles)?user.roles:[user.role].filter(Boolean);
  const currentUser=window.QUALEXA_CORE_CONTEXT?.()?.user||{};
  const currentRoles=Array.isArray(currentUser.roles)?currentUser.roles:[currentUser.role].filter(Boolean);
  const isGlobalAdmin=currentRoles.includes("global_admin");
  if(!isGlobalAdmin&&roles.some(role=>["global_admin","structure_moderator"].includes(role))){window.alert("Ce compte dispose d’un rôle d’administration protégé.");return;}
  const existing=user.master_data_permissions||{};
  let dialog=enterprisePanel.querySelector("#qxEnterprisePermissionsDialog");if(dialog)dialog.remove();
  dialog=document.createElement("dialog");dialog.id="qxEnterprisePermissionsDialog";dialog.className="qx-enterprise-record-dialog";
  const categories=Object.entries(enterpriseRecordLabels);
  const rows=categories.map(([key,model])=>{
   const rights=existing[key]||{};
   return '<div class="qx-enterprise-permission-row"><strong>'+model.title+'</strong><label><input type="checkbox" name="'+key+'_create" '+(rights.create===true?"checked":"")+'> Création</label><label><input type="checkbox" name="'+key+'_update" '+(rights.update===true?"checked":"")+'> Modification</label></div>';
  }).join("");
  const name=user.full_name||user.fullName||user.username||"Collaborateur";
  const currentSites=new Set([...(Array.isArray(user.site_ids)?user.site_ids:[]),user.site_id].filter(Boolean));
  const siteRows=availableSites.length?availableSites.map(site=>'<label><input type="checkbox" name="site_access" value="'+String(site.id).replace(/"/g,"&quot;")+'" '+((currentSites.has(site.id)&&site.active!==false)?"checked":"")+((String(user.site_id||"")===String(site.id)||site.active===false)?" disabled":"")+' > '+String(site.name||site.code||site.id).replace(/&/g,"&amp;").replace(/</g,"&lt;")+'</label>').join(""):'<p class="qx-enterprise-form-hint">Aucun site actif enregistré pour cette entreprise.</p>';
  dialog.innerHTML='<form method="dialog" class="qx-enterprise-record-form"><div class="qx-enterprise-record-form-head"><div><small>QUALEXA CORE / HABILITATIONS</small><h3>Droits du collaborateur</h3><p>'+String(name).replace(/&/g,"&amp;").replace(/</g,"&lt;")+'</p></div><button type="button" data-permission-close aria-label="Fermer">×</button></div><h4>Sites autorisés</h4><div class="qx-enterprise-permission-editor qx-enterprise-site-access-editor">'+siteRows+'</div><h4>Actions par référentiel</h4><div class="qx-enterprise-permission-editor">'+rows+'</div><p class="qx-enterprise-form-hint">Un utilisateur sans site attribué ne voit aucun équipement ni lot propre à un site. Les produits et matières au niveau entreprise restent consultables selon ses droits.</p><div class="qx-enterprise-record-form-actions"><button type="button" class="qx-enterprise-cancel-button" data-permission-close>Annuler</button><button type="submit" class="qx-enterprise-save-button">Enregistrer les accès</button></div></form>';
  enterprisePanel.append(dialog);
  dialog.querySelectorAll("[data-permission-close]").forEach(button=>button.addEventListener("click",()=>dialog.close()));
  dialog.querySelector("form").addEventListener("submit",async event=>{
   event.preventDefault();const form=new FormData(event.currentTarget),permissions={};
   categories.forEach(([key])=>{permissions[key]={create:form.has(key+"_create"),update:form.has(key+"_update")};});
   try{
    const siteIds=[...form.querySelectorAll('input[name="site_access"]:checked')].map(input=>input.value).filter(id=>String(id)!==String(user.site_id||""));
    await api.setUserSiteAccess(user.id,siteIds);
    await api.setUserPermissions(user.id,permissions);
    dialog.close();dialog.remove();renderEnterpriseCategory("users");
   }
   catch(error){window.alert(error.message||"Impossible d’enregistrer les habilitations.");}
  });
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});dialog.showModal();
 };
 // Affichage des données réelles du référentiel local, sans jeu de démonstration.
 const enterpriseRecordLabels={
  equipment:{title:"Équipements",prefix:"EQ",extra:[["equipment_type","Type d’équipement"],["department","Structure / service"],["location","Localisation"],["manufacturer","Fabricant"],["serial","N° de série"],["site_id","Identifiant du site"]]},
  products:{title:"Produits",prefix:"PRD",extra:[["product_type","Type de produit"],["dosage_form","Forme pharmaceutique"],["strength","Dosage / concentration"],["site_id","Site autorisé"]]},
  batches:{title:"Lots",prefix:"LOT",extra:[["batch_type","Type de lot"],["manufacture_date","Date de fabrication"],["expiry_date","Date de péremption"],["site_id","Site de fabrication"]]},
  materials:{title:"Matières premières",prefix:"MAT",extra:[["material_type","Type de matière"],["supplier","Fournisseur"],["grade","Qualité / grade"]]},
  packaging:{title:"Articles de conditionnement",prefix:"PAC",extra:[["packaging_type","Type d’article"],["supplier","Fournisseur"],["material","Matière"]]},
  other:{title:"Autres articles",prefix:"ART",extra:[["article_type","Famille d’article"],["supplier","Fournisseur"],["location","Emplacement"]]}
 };
 const renderEnterpriseRecords=async(category,host)=>{
  const api=window.QUALEXA_ENTERPRISE_DATA;
  if(!api){const state=document.createElement("p");state.className="qx-enterprise-users-state is-unavailable";state.textContent="Le service de référentiel n’est pas initialisé dans cet environnement.";host.append(state);return;}
  const rights=api.capabilities(category);
  if(!rights.read){const state=document.createElement("p");state.className="qx-enterprise-users-state is-unavailable";state.textContent="Aucun accès de lecture n’est attribué à ce référentiel.";host.append(state);return;}
  const model=enterpriseRecordLabels[category];
  const toolbar=document.createElement("div");toolbar.className="qx-enterprise-record-toolbar";
  const count=document.createElement("span");count.className="qx-enterprise-record-count";count.textContent="Chargement des références…";toolbar.append(count);
  if(rights.create){const add=document.createElement("button");add.type="button";add.className="qx-enterprise-add-button";add.textContent="+ Ajouter une référence";add.addEventListener("click",()=>openEnterpriseRecordDialog(category,null));toolbar.append(add);}
  host.append(toolbar);
  let records=[],sites=[];
  try{[records,sites]=await Promise.all([api.list(category),api.listSites()]);}catch(error){count.textContent=error.message||"Lecture impossible.";count.classList.add("is-error");return;}
  const siteNames=new Map(sites.map(site=>[String(site.id),site.name||site.code||site.id]));
  count.textContent=records.length+" référence(s)";
  if(!records.length){const empty=document.createElement("div");empty.className="qx-enterprise-record-empty";empty.innerHTML='<span aria-hidden="true">◇</span><strong>Aucune référence enregistrée</strong><p>Ce référentiel ne contient pas encore de donnée pour votre périmètre.</p>';host.append(empty);return;}
  const wrap=document.createElement("div");wrap.className="qx-enterprise-record-table-wrap";
  const table=document.createElement("table");table.className="qx-enterprise-record-table";
  const head=document.createElement("thead"),headRow=document.createElement("tr");
  ["Référence","Désignation","Structure / site","Statut",""].forEach(label=>{const th=document.createElement("th");th.scope="col";th.textContent=label;headRow.append(th);});head.append(headRow);
  const body=document.createElement("tbody");
  records.forEach(record=>{
   const row=document.createElement("tr");
   const siteLabel=record.site_id?(siteNames.get(String(record.site_id))||record.site_id):"Entreprise";
   const values=[record.code||record.reference||record.lot_number||"—",record.name||record.label||"—",[record.department,siteLabel].filter(Boolean).join(" · "),record.status||"Actif"];
   values.forEach((value,index)=>{const cell=document.createElement("td");cell.textContent=String(value);cell.setAttribute("data-label",["Référence","Désignation","Structure / site","Statut"][index]);row.append(cell);});
   const actions=document.createElement("td");actions.setAttribute("data-label","Actions");
   if(rights.update){const edit=document.createElement("button");edit.type="button";edit.className="qx-enterprise-edit-button";edit.textContent="Modifier";edit.addEventListener("click",()=>openEnterpriseRecordDialog(category,record));actions.append(edit);}
   else {const read=document.createElement("span");read.className="qx-enterprise-readonly-label";read.textContent="Lecture seule";actions.append(read);}
   row.append(actions);body.append(row);
  });
  table.append(head,body);wrap.append(table);host.append(wrap);
  if(!rights.create&&!rights.update){const note=document.createElement("p");note.className="qx-enterprise-permission-note";note.textContent="Consultation uniquement : aucun droit de création ou de modification n’est attribué à votre compte pour cette catégorie.";host.append(note);}
 };
 const openEnterpriseRecordDialog=async(category,record=null)=>{
  const api=window.QUALEXA_ENTERPRISE_DATA,rights=api?.capabilities(category)||{};
  if(record?!rights.update:!rights.create){window.alert("Cette action n’est pas autorisée par vos habilitations.");return;}
  const model=enterpriseRecordLabels[category];if(!model)return;
  let availableSites=[];
  try{availableSites=await api.listSites();}catch(error){window.alert(error.message||"Impossible de charger les sites.");return;}
  let dialog=enterprisePanel.querySelector("#qxEnterpriseRecordDialog");
  if(dialog)dialog.remove();
  dialog=document.createElement("dialog");dialog.id="qxEnterpriseRecordDialog";dialog.className="qx-enterprise-record-dialog";
  const fields=[["code",category==="batches"?"N° de lot":"Référence",true],["name","Désignation",true],["description","Description",false],["status","Statut",false],...model.extra];
  const fieldMarkup=fields.map(([name,label,required])=>{
   const value=record?.[name]??(name==="status"?"Actif":name==="department"?(window.QUALEXA_CORE_CONTEXT?.()?.user?.department||""):"");
   if(name==="site_id"){
    const mustSelect=category==="equipment"||category==="batches";
    const options=availableSites.filter(site=>site.active!==false).map(site=>'<option value="'+String(site.id).replace(/"/g,"&quot;")+'" '+(String(value)===String(site.id)?"selected":"")+'>'+String(site.name||site.code||site.id).replace(/&/g,"&amp;").replace(/</g,"&lt;")+'</option>').join("");
    return '<label class="qx-enterprise-form-field"><span>'+label+(mustSelect?" *":"")+'</span><select name="site_id" '+(mustSelect?"required":"")+'><option value="">'+(mustSelect?"Sélectionner un site":"Tous les sites de l’entreprise")+'</option>'+options+'</select></label>';
   }
   if(name==="status")return '<label class="qx-enterprise-form-field"><span>'+label+'</span><select name="status"><option '+(value==="Actif"?"selected":"")+'>Actif</option><option '+(value==="Disponible"?"selected":"")+'>Disponible</option><option '+(value==="En service"?"selected":"")+'>En service</option><option '+(value==="Hors service"?"selected":"")+'>Hors service</option><option '+(value==="Inactif"?"selected":"")+'>Inactif</option></select></label>';
   return '<label class="qx-enterprise-form-field"><span>'+label+(required?" *":"")+'</span><input name="'+name+'" value="'+String(value).replace(/&/g,"&amp;").replace(/"/g,"&quot;").replace(/</g,"&lt;")+'" '+(required?"required":"")+'></label>';
  }).join("");
  dialog.innerHTML='<form method="dialog" class="qx-enterprise-record-form"><div class="qx-enterprise-record-form-head"><div><small>QUALEXA CORE / MASTER DATA</small><h3>'+(record?"Modifier la référence":"Nouvelle référence")+' · '+model.title+'</h3></div><button type="button" data-record-close aria-label="Fermer">×</button></div><div class="qx-enterprise-record-form-grid">'+fieldMarkup+'</div><p class="qx-enterprise-form-hint">Les droits sont vérifiés avant chaque enregistrement. La référence reste rattachée à votre entreprise.</p><div class="qx-enterprise-record-form-actions"><button type="button" class="qx-enterprise-cancel-button" data-record-close>Annuler</button><button type="submit" class="qx-enterprise-save-button">Enregistrer</button></div></form>';
  enterprisePanel.append(dialog);
  dialog.querySelectorAll("[data-record-close]").forEach(button=>button.addEventListener("click",()=>dialog.close()));
  dialog.querySelector("form").addEventListener("submit",async event=>{
   event.preventDefault();
   const form=new FormData(event.currentTarget),payload=Object.fromEntries(form.entries());
   try{
    if(record)await api.update(category,record.id,payload);
    else await api.create(category,payload);
    dialog.close();dialog.remove();
    const active=enterprisePanel.querySelector("[data-enterprise-category].is-active")?.dataset.enterpriseCategory||category;
    renderEnterpriseCategory(active);
   }catch(error){window.alert(error.message||"Enregistrement impossible.");}
  });
  dialog.addEventListener("close",()=>dialog.remove(),{once:true});
  dialog.showModal();
 };
 const updateEnterpriseContext=()=>{
  const current=window.QUALEXA_CORE_CONTEXT?.()||{};
  const company=current.company;
  const user=current.user||{};
  const companyName=company?.name||user.company_name||"Entreprise non renseignée";
  const structure=current.structure?.name||"Périmètre selon vos habilitations";
  const usersEntry=enterprisePanel.querySelector("[data-enterprise-admin-only]");
  if(usersEntry)usersEntry.hidden=!canManageEnterpriseUsers();
  enterpriseButton.querySelector("[data-enterprise-name]").textContent=companyName;
  enterprisePanel.querySelector("[data-enterprise-panel-name]").textContent=companyName;
  enterprisePanel.querySelector("[data-enterprise-panel-scope]").textContent=structure;
 };
 const closeEnterprisePanel=()=>{
  enterprisePanel.hidden=true;enterpriseButton.setAttribute("aria-expanded","false");
  enterpriseButton.classList.remove("is-open");
 };
 const openEnterprisePanel=()=>{
  updateEnterpriseContext();renderEnterpriseCategory("overview");
  enterprisePanel.hidden=false;enterpriseButton.setAttribute("aria-expanded","true");
  enterpriseButton.classList.add("is-open");
 };
 enterpriseButton.addEventListener("click",()=>enterprisePanel.hidden?openEnterprisePanel():closeEnterprisePanel());
 enterprisePanel.querySelector("[data-enterprise-close]").addEventListener("click",closeEnterprisePanel);
 enterprisePanel.querySelectorAll("[data-enterprise-category]").forEach(button=>button.addEventListener("click",()=>renderEnterpriseCategory(button.dataset.enterpriseCategory)));
 document.addEventListener("click",event=>{
  if(!enterprisePanel.hidden&&!enterprisePanel.contains(event.target)&&!enterpriseButton.contains(event.target))closeEnterprisePanel();
 });
 document.addEventListener("keydown",event=>{if(event.key==="Escape"&&!enterprisePanel.hidden){closeEnterprisePanel();enterpriseButton.focus();}});
 const apps=bar.querySelector(".qx-global-apps");
 const render=()=>{
  const allowed=items.filter(([id])=>canOpen(id));
  apps.replaceChildren();
  allowed.forEach(([id,label,description])=>{
   const button=document.createElement("button");button.type="button";button.className="qx-global-app";button.dataset.switchToModule=id;button.title=description;button.setAttribute("aria-label",label);
   const icon=document.createElement("span");icon.className="qx-global-app-icon";icon.textContent=label==="CAPA"?"CA":label.replace("Q-","").slice(0,2);
   const text=document.createElement("small");text.textContent=label;
   button.append(icon,text);apps.append(button);
  });
  bar.querySelector(".qx-global-core-wrap").hidden=!canManageCore();
  updateEnterpriseContext();
  bar.style.setProperty("--qx-app-count",String(Math.max(1,allowed.length)));
  bar.classList.toggle("qx-global-appbar-empty",!allowed.length);
 };
 const updateVisibility=()=>{
  const landing=document.getElementById("landingView");
  const onPublicHome=Boolean(landing&&!landing.classList.contains("hidden"));
  const inWorkspace=!onPublicHome&&(Boolean(document.getElementById("appView")&&!document.getElementById("appView").classList.contains("hidden"))||Boolean(document.getElementById("coreAdminView")&&!document.getElementById("coreAdminView").classList.contains("hidden"))||Boolean(document.getElementById("qualexaModuleRouteHost")&&!document.getElementById("qualexaModuleRouteHost").classList.contains("hidden"))||Boolean(document.querySelector("#deviWorkspace:not(.hidden),#inspectWorkspace:not(.hidden),#riskiWorkspace:not(.hidden),#qaAcademyWorkspace:not(.hidden),#networkWorkspace:not(.hidden)")));
  const login=document.getElementById("loginView");
  const loginOpen=Boolean(login&&!login.classList.contains("hidden"));
  const keepBarForConsulting=consultingMode&&onPublicHome&&!loginOpen;
  const keepBarForAuthenticatedHome=authenticatedHomeMode&&onPublicHome&&!loginOpen;
  bar.classList.toggle("is-visible",inWorkspace||keepBarForConsulting||keepBarForAuthenticatedHome);
  if(inWorkspace||keepBarForConsulting||keepBarForAuthenticatedHome)render();
 };
 window.addEventListener("qualexa:authenticated-home",event=>{
  authenticatedHomeMode=Boolean(event.detail?.authenticated);
  consultingMode=false;
  updateVisibility();
 });
 const goHome=()=>{
  authenticatedHomeMode=false;
  consultingMode=false;
  document.getElementById("appView")?.classList.add("hidden");
  document.getElementById("coreAdminView")?.classList.add("hidden");
  document.getElementById("qualexaModuleRouteHost")?.classList.add("hidden");
  document.getElementById("loginView")?.classList.add("hidden");
  document.querySelectorAll("#deviWorkspace,#inspectWorkspace,#riskiWorkspace,#qaAcademyWorkspace,#networkWorkspace").forEach(node=>{node.replaceChildren();node.remove();});
  document.getElementById("landingView")?.classList.remove("hidden");
  document.body.classList.remove("qx-login-open");
  window.scrollTo({top:0,behavior:"smooth"});
  updateVisibility();
 };
 bar.querySelector("[data-qualexa-core]").addEventListener("click",()=>{
  const user=window.QUALEXA_CORE_CONTEXT?.()?.user;
  const roles=Array.isArray(user?.roles)?user.roles:[user?.role].filter(Boolean);
  if(!roles.includes("global_admin")&&!roles.includes("structure_moderator")){
   window.alert("Accès réservé à l’administrateur global et aux modérateurs d’entreprise.");
   return;
  }
  const opened=window.QUALEXA_CORE_ADMIN?.open?.();
  if(!opened) console.warn("[QUALEXA CORE] L’interface de gestion des comptes n’est pas disponible.");
 });
 bar.querySelector("[data-qualexa-home]").addEventListener("click",goHome);
 bar.querySelector("[data-qualexa-academy]").addEventListener("click",()=>{
  document.getElementById("appView")?.classList.add("hidden");
  document.getElementById("coreAdminView")?.classList.add("hidden");
  document.getElementById("qualexaModuleRouteHost")?.classList.add("hidden");
  document.querySelectorAll("#deviWorkspace,#inspectWorkspace,#riskiWorkspace,#qaAcademyWorkspace,#networkWorkspace").forEach(node=>{node.replaceChildren();node.remove();});
  window.dispatchEvent(new CustomEvent("qualexa:module-navigation-request",{detail:{moduleId:"qa-academy"}}));
 });
 bar.querySelector("[data-qualexa-consulting]").addEventListener("click",()=>{
  // Ouvrir le conseil comme une vue publique sans détruire les espaces actifs ni toucher à la session.
  consultingMode=true;
  document.getElementById("appView")?.classList.add("hidden");
  document.getElementById("coreAdminView")?.classList.add("hidden");
  document.getElementById("qualexaModuleRouteHost")?.classList.add("hidden");
  document.getElementById("loginView")?.classList.add("hidden");
  document.getElementById("landingView")?.classList.remove("hidden");
  document.body.classList.remove("qx-login-open");
  updateVisibility();
  requestAnimationFrame(()=>document.getElementById("consulting")?.scrollIntoView({behavior:"smooth",block:"start"}));
 });
 document.addEventListener("click",event=>{
  const item=event.target.closest("[data-switch-to-module]");
  if(!item||!bar.contains(item))return;
  const id=item.dataset.switchToModule;
  if(!canOpen(id)){item.disabled=true;return;}
  document.getElementById("appView")?.classList.add("hidden");
  document.getElementById("coreAdminView")?.classList.add("hidden");
  document.getElementById("qualexaModuleRouteHost")?.classList.add("hidden");
  document.querySelectorAll("#deviWorkspace,#inspectWorkspace,#riskiWorkspace,#qaAcademyWorkspace,#networkWorkspace").forEach(node=>{node.replaceChildren();node.remove();});
  if(id==="elogbook"&&typeof window.enterElogbook==="function"){window.enterElogbook();return;}
  const target=document.querySelector(`.module-grid [data-open-module="${CSS.escape(id)}"]`);
  if(target){target.click();return;}
  window.dispatchEvent(new CustomEvent("qualexa:module-navigation-request",{detail:{moduleId:id}}));
 });
 const observer=new MutationObserver(updateVisibility);
 ["landingView","appView","coreAdminView","qualexaModuleRouteHost","deviWorkspace","inspectWorkspace","riskiWorkspace","qaAcademyWorkspace","networkWorkspace"].forEach(id=>{const node=document.getElementById(id);if(node)observer.observe(node,{attributes:true,attributeFilter:["class"]});});
 // Observe les espaces créés à la demande après le démarrage du sélecteur global.
 observer.observe(document.body,{childList:true});
 document.addEventListener("qualexa:module-navigation-request",updateVisibility);
 updateVisibility();
}
/** Espace personnel central CORE V2.2.0 — aucune persistance locale de substitution. */
function setupCoreAccountDialog() {
 const dialog=document.getElementById("coreAccountDialog"),form=document.getElementById("coreAccountForm");
 if(!dialog||!form||dialog.dataset.bound==="true") return; dialog.dataset.bound="true";
 const status=dialog.querySelector("#coreAccountStatus"),save=dialog.querySelector("#coreAccountSave");
 const fields=["phone","linkedinUrl","headline","bio","language","timeZone","visibility"];
 const setStatus=(message,warning=false)=>{status.className="notice"+(warning?" warning":"");status.textContent=message;};
 const enable=ok=>{fields.forEach(k=>form.elements[k].disabled=!ok);form.elements.avatar.disabled=!ok;save.disabled=!ok;};
 async function openAccount(){
  const user=window.QUALEXA_CORE_CONTEXT?.()?.user||{};
  const fullName=[user.firstName,user.lastName].filter(Boolean).join(" ")||user.full_name||user.name||"Compte QUALEXA";
  dialog.querySelector("#coreAccountName").textContent=fullName;
  dialog.querySelector("#coreAccountEmail").textContent=user.email||user.username||"Identité attribuée par l'administrateur global";
  dialog.querySelector("#coreAccountAvatar").textContent=(fullName.match(/\b\p{L}/gu)||["Q"]).slice(0,2).join("").toUpperCase();
  form.reset();form.elements.timeZone.value="Africa/Algiers";enable(false);dialog.showModal();
  const api=window.QUALEXA_CORE_SERVICES;
  if(!api?.profile?.get||!api?.profile?.update||!api?.profile?.uploadAvatar){setStatus("Le profil central n'est pas raccordé au serveur CORE authentifié. Consultation et modification indisponibles ; aucune donnée ne sera enregistrée localement.",true);return;}
  try{const p=await api.profile.get();fields.forEach(k=>form.elements[k].value=p?.[k]??(k==="language"?"fr":k==="timeZone"?"Africa/Algiers":k==="visibility"?"company":""));enable(true);setStatus("Profil chargé depuis QUALEXA CORE. L'identité et les habilitations restent administrées centralement.");}
  catch(e){setStatus("Impossible de charger le profil CORE. Contacte l'administrateur.",true);console.error("[CORE] Profile read failed",e);}
 }
 document.addEventListener("click",e=>{if(e.target.closest("[data-open-core-account]"))openAccount();if(e.target.closest("[data-close-core-account]"))dialog.close();});
 form.addEventListener("submit",async e=>{e.preventDefault();const api=window.QUALEXA_CORE_SERVICES;if(!api?.profile?.update)return;save.disabled=true;try{await api.profile.update(Object.fromEntries(fields.map(k=>[k,form.elements[k].value])));const file=form.elements.avatar.files?.[0];if(file)await api.profile.uploadAvatar(file);setStatus("Préférences personnelles enregistrées dans QUALEXA CORE.");}catch(err){setStatus("Enregistrement refusé ou indisponible. Vérifie les informations et réessaie.",true);console.error("[CORE] Profile update failed",err);}finally{save.disabled=false;}});
}

export async function startQualexa() {
  setupNewsletterSignup();
  setupSolutionOverviewModal();
  setupCoreAccountDialog();
  setupCoreAppSwitcher();
  if (window.__QUALEXA_LEGACY_RUNTIME_STARTED__) return;
  window.__QUALEXA_LEGACY_RUNTIME_STARTED__ = true;
  try {
    // Prépare les routes des modules avant le runtime historique : Q-DEVI reste
    // accessible depuis le portail même si un composant legacy échoue ensuite.
    renderModuleWorkspace();
    await loadLegacyRuntime();
    // Restaurer la session seulement après le chargement complet des helpers de permissions (09-users-permissions.js).
    const serverAuthHandled = await window.restoreQualexaServerSession?.();
    if (!serverAuthHandled) window.restoreQualexaLocalSession?.();
    // Les permissions sont désormais chargées : actualiser la liste des applications
    // autorisées dans la barre globale après le runtime historique.
    document.dispatchEvent(new Event("qualexa:module-navigation-request"));
    // En mode de développement actuel, conserver l’administration CORE historique connectée
    // au compte administrateur local : elle permet de gérer les comptes et organisations
    // via les fonctions existantes. Le tableau CORE V2.3 dépend d’une API serveur
    // non raccordée dans ce déploiement et désactivait donc toutes les commandes de gestion.
    // Q-LOGBOOK conserve son authentification historique locale en développement.
    // Ne pas le bloquer sur un contexte CORE distinct : enterElogbook() affiche
    // lui-même l'écran de connexion et applique les contrôles de rôle du module.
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
