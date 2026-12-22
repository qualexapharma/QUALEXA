/**
 * QUALEXA NETWORK — espace professionnel pharmaceutique.
 * Version du module : 2.7.0.
 *
 * Ce module consomme les services communs exposés par QUALEXA CORE.
 * Il ne crée ni comptes, ni habilitations, ni moteur local de notifications.
 * Les fonctions métier qui nécessitent une API serveur restent désactivées
 * tant que leur contrat et leur persistance ne sont pas disponibles.
 */

import { createNetworkCoreAdapter } from "./network-core-adapter.js";
import { createNetworkRelationSpaceAdapter, renderRelationSpaceMap, renderRelationSpaceDemo } from "./network-relation-space.js";
import { createNetworkSearchAdapter, createNetworkContextAdapter, createNetworkPreferencesAdapter, createNetworkDirectoryAdapter, createNetworkMissionAdapter, createNetworkJobAdapter, createNetworkRequestAdapter, createNetworkCommunityAdapter } from "./network-service-contracts.js";

export const NETWORK_VERSION = "2.7.0";

const NAVIGATION = Object.freeze([
  { group: "Vue d'ensemble", items: [{ id: "dashboard", label: "Tableau de bord", icon: "⌂" }, { id: "preferences", label: "Préférences", icon: "⚙" }] },
  { group: "Relations professionnelles", items: [{ id: "relation-space", label: "Espace de relations", icon: "✧" }] },
  { group: "Annuaire professionnel", items: [
    { id: "companies", label: "Entreprises", icon: "▦" },
    { id: "experts", label: "Experts", icon: "✦" },
    { id: "suppliers", label: "Fournisseurs", icon: "◇" },
    { id: "laboratories", label: "Laboratoires", icon: "⚗" }
  ] },
  { group: "Opportunités", items: [
    { id: "opportunity-center", label: "Centre de pilotage", icon: "◎" },
    { id: "marketplace", label: "Marketplace", icon: "▤" },
    { id: "missions", label: "Missions", icon: "↗" },
    { id: "jobs", label: "Recrutement", icon: "▣" }
  ] },
  { group: "Communauté", items: [
    { id: "groups", label: "Groupes & communautés", icon: "♧" },
    { id: "events", label: "Événements", icon: "◷" }
  ] },
  { group: "Ressources professionnelles", items: [
    { id: "knowledge", label: "Knowledge Hub", icon: "▥" },
    { id: "regulatory", label: "Regulatory Watch", icon: "⚖" },
    { id: "verified", label: "Verified Profiles", icon: "✓" }
  ] }
]);

const PAGE_DETAILS = Object.freeze({
  "relation-space": ["Espace de relations", "Cartographie personnelle de vos profils professionnels sélectionnés."],
  "opportunity-center": ["Centre de pilotage", "Vue consolidée des demandes, missions et offres d’emploi."],
  companies: ["Entreprises", "Annuaire professionnel des organisations pharmaceutiques, industrielles et de services."],
  experts: ["Experts", "Espace intégré QUALEXA EXPERT NETWORK : compétences, expériences, disponibilités et prestations."],
  suppliers: ["Fournisseurs", "Annuaire et catalogues de matières premières, articles de conditionnement, équipements et services."],
  laboratories: ["Laboratoires", "Capacités analytiques, prestations spécialisées et demandes d'analyses."],
  marketplace: ["Marketplace", "Espace de découverte des prestations, offres et demandes professionnelles."],
  missions: ["Missions", "Publication, recherche, candidature et suivi des missions professionnelles."],
  jobs: ["Recrutement", "Offres d'emploi pharmaceutiques et suivi des candidatures."],
  groups: ["Groupes & communautés", "Communautés professionnelles, discussions et partage de ressources."],
  events: ["Événements", "Congrès, séminaires, webinaires, salons et inscriptions."],
  knowledge: ["Knowledge Hub", "Ressources professionnelles, guides et publications autorisées."],
  regulatory: ["Regulatory Watch", "Veille réglementaire rattachée aux publications et sources officielles."],
  verified: ["Verified Profiles", "Processus de vérification des éléments déclarés dans les profils."]
});

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

/** Résout la destination métier d'un résultat de recherche sans dépendre du DOM. */
export function getNetworkSearchResultTarget(item = {}) {
  const resultType = String(item.type || item.category || "").trim().toLowerCase();
  const targets = {
    company: ["companyId", "Consulter l'entreprise →"],
    companies: ["companyId", "Consulter l'entreprise →"],
    entreprise: ["companyId", "Consulter l'entreprise →"],
    entreprises: ["companyId", "Consulter l'entreprise →"],
    expert: ["expertId", "Consulter le profil →"],
    experts: ["expertId", "Consulter le profil →"],
    supplier: ["supplierId", "Consulter le fournisseur →"],
    suppliers: ["supplierId", "Consulter le fournisseur →"],
    laboratory: ["laboratoryId", "Consulter le laboratoire →"],
    laboratories: ["laboratoryId", "Consulter le laboratoire →"],
    mission: ["missionId", "Consulter la mission →"],
    missions: ["missionId", "Consulter la mission →"],
    job: ["jobId", "Consulter l'offre →"],
    jobs: ["jobId", "Consulter l'offre →"]
  };
  const target = targets[resultType];
  return item.id && target ? { dataKey: target[0], label: target[1], id: String(item.id) } : null;
}

/** Détermine l'action de participation à proposer à partir du statut métier renvoyé par le serveur. */
export function getNetworkCommunityActionState(page, item = {}) {
  const isEvent = page === "events";
  const status = isEvent
    ? String(item.registrationStatus || item.participationStatus || "").toLowerCase()
    : String(item.membershipStatus || item.participationStatus || "").toLowerCase();
  const active = isEvent
    ? ["registered", "confirmed", "attending"].includes(status)
    : ["member", "joined", "active"].includes(status);
  return {
    actionName: isEvent ? (active ? "unregister" : "register") : (active ? "leave" : "join"),
    label: isEvent
      ? (active ? "Annuler mon inscription" : "S'inscrire à l'événement")
      : (active ? "Quitter le groupe" : "Rejoindre le groupe")
  };
}

/** Indique si un enregistrement NETWORK n'accepte plus de nouvelle réponse ou candidature selon son statut métier. */
export function isNetworkRecordClosed(status) {
  return ["closed", "cancelled", "completed", "filled"].includes(String(status ?? "").trim().toLowerCase());
}

/** Normalise le résultat d'un contrôle de service sans déduire un total depuis une page partielle. */
export function getNetworkDashboardServiceState(response) {
  if (!response || typeof response !== "object" || !Array.isArray(response.items)) {
    return { connected: false, total: null };
  }
  const rawTotal = response.total ?? response.totalCount ?? response.count;
  const total = Number(rawTotal);
  return {
    connected: true,
    total: rawTotal !== undefined && rawTotal !== null && Number.isFinite(total) && total >= 0
      ? total
      : null
  };
}

/** Résume les statuts des seuls enregistrements reçus, sans extrapoler le total serveur. */
export function summarizeNetworkOpportunityRecords(items = []) {
  const records = Array.isArray(items) ? items : [];
  return records.reduce((summary, item) => {
    const status = String(item?.status ?? "").trim().toLowerCase();
    summary.total += 1;
    if (!status) summary.unknown += 1;
    else if (isNetworkRecordClosed(status)) summary.closed += 1;
    else summary.open += 1;
    return summary;
  }, { total: 0, open: 0, closed: 0, unknown: 0 });
}

/** Convertit les valeurs métier simples ou structurées en texte lisible sans exposer [object Object]. */
export function formatNetworkDirectoryValue(value) {
  if (value == null || value === "") return "";
  if (Array.isArray(value)) return value.map(formatNetworkDirectoryValue).filter(Boolean).join(" · ");
  if (typeof value === "object") {
    const preferred = ["name", "title", "label", "reference", "value", "description"];
    for (const key of preferred) {
      if (value[key] != null && value[key] !== "") return formatNetworkDirectoryValue(value[key]);
    }
    return "";
  }
  return String(value).trim();
}

/** Construit un élément HTML sans injecter de contenu utilisateur comme balisage. */
function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

export function mountNetwork(container) {
  if (!container || typeof container.replaceChildren !== "function") {
    throw new TypeError("QUALEXA NETWORK nécessite un conteneur DOM valide.");
  }

  // La façade CORE centralise identité, notifications et accès CONNECT.
  const core = createNetworkCoreAdapter({
    getContext: () => window.QUALEXA_CORE_CONTEXT?.() ?? null,
    notifications: window.QUALEXA_NOTIFICATIONS,
    connect: window.QUALEXA_CONNECT
  });
  const executionContext = core.getExecutionContext();
  const user = executionContext.user;
  const organization = executionContext.organization;
  let activePage = "dashboard";
  // Conserve la référence du rendu temporaire afin de libérer ses observateurs à la sortie de l’écran.
  let relationSpaceDemoHandle = null;
  // Le service de recherche est injecté par l'intégration applicative ; aucun stockage local n'est utilisé.
  const searchService = window.QUALEXA_NETWORK_SERVICES?.search ?? null;
  const search = createNetworkSearchAdapter(searchService);
  const contextService = window.QUALEXA_NETWORK_SERVICES?.context ?? null;
  const contextAdapter = createNetworkContextAdapter(contextService);
  const preferencesService = window.QUALEXA_NETWORK_SERVICES?.preferences ?? null;
  const preferencesAdapter = createNetworkPreferencesAdapter(preferencesService);
  const companyService = window.QUALEXA_NETWORK_SERVICES?.companies ?? null;
  const companies = createNetworkDirectoryAdapter(companyService, "companies");
  // L'annuaire experts utilise le même contrat sécurisé que les autres annuaires.
  const expertService = window.QUALEXA_NETWORK_SERVICES?.experts ?? null;
  const experts = createNetworkDirectoryAdapter(expertService, "experts");
  // Annuaire fournisseurs : service métier distinct, sans stockage local.
  const supplierService = window.QUALEXA_NETWORK_SERVICES?.suppliers ?? null;
  const suppliers = createNetworkDirectoryAdapter(supplierService, "suppliers");
  // Les laboratoires sont fournis par leur API métier ; aucun résultat local simulé.
  const laboratoryService = window.QUALEXA_NETWORK_SERVICES?.laboratories ?? null;
  const laboratories = createNetworkDirectoryAdapter(laboratoryService, "laboratories");

  // Les missions sont gérées par une API persistante avec autorisation serveur CORE.
  const missionService = window.QUALEXA_NETWORK_SERVICES?.missions ?? null;
  const missions = createNetworkMissionAdapter(missionService);

  // Recrutement : les offres et candidatures sont persistées par le service métier.
  // L'organisation et l'identité du candidat sont toujours déterminées côté serveur via CORE.
  const jobService = window.QUALEXA_NETWORK_SERVICES?.jobs ?? null;
  const jobs = createNetworkJobAdapter(jobService);

  // Marketplace : demandes de consultation et de devis persistées par le service quotes.
  const quoteService = window.QUALEXA_NETWORK_SERVICES?.quotes ?? null;
  const quoteRequests = createNetworkRequestAdapter(quoteService, "quotes");

  // Groupes et événements utilisent le contrat d'annuaire persistant commun, sans données locales.
  const groupService = window.QUALEXA_NETWORK_SERVICES?.groups ?? null;
  const groups = createNetworkDirectoryAdapter(groupService, "groups");
  const groupParticipation = createNetworkCommunityAdapter(groupService, "groups");
  const eventService = window.QUALEXA_NETWORK_SERVICES?.events ?? null;
  const events = createNetworkDirectoryAdapter(eventService, "events");
  const eventParticipation = createNetworkCommunityAdapter(eventService, "events");
  // L’espace de relations est alimenté uniquement par son service persistant ; CORE conserve l’identité du titulaire.
  const relationSpaceService = window.QUALEXA_NETWORK_SERVICES?.relationSpace ?? null;
  const relationSpace = createNetworkRelationSpaceAdapter(relationSpaceService);



  const shell = element("div", "qx-network");
  shell.innerHTML = `
    <aside class="qxn-sidebar" aria-label="Navigation QUALEXA NETWORK">
      <div class="qxn-brand">
        <img class="qxn-mark" src="qualexa-logo-ruban-classique.png" alt="QUALEXA">
        <span><b>QUALEXA</b><small>NETWORK · PHARMA</small></span>
      </div>
      <div class="qxn-product-version">
        <span>QUALEXA NETWORK</span><b>V${escapeHTML(NETWORK_VERSION)}</b>
      </div>
      <nav class="qxn-nav"></nav>
      <div class="qxn-sidebar-foot">
        <span class="qxn-core-dot"></span>
        <span>Services transversaux CORE</span>
      </div>
    </aside>
    <main class="qxn-main">
      <header class="qxn-topbar">
        <div><span class="qxn-eyebrow">RÉSEAU PROFESSIONNEL PHARMACEUTIQUE</span><h1 class="qxn-page-title">Tableau de bord</h1></div>
        <div class="qxn-top-actions">
          <span class="qxn-context"></span>
          <button class="qxn-context-switch" type="button" ${contextService ? "" : "disabled"}>Changer de contexte</button><button class="qxn-context-switch" type="button" data-portal-back>← Retour aux Q-APP</button>
          <button class="qxn-global-search" type="button">Recherche</button>
          <button class="qxn-connect" type="button">CONNECT ↗</button>
          <button class="qxn-notifications" type="button">Notifications <span class="qxn-notif-count">0</span></button>
          <button class="qxn-theme-toggle" type="button" data-theme-toggle aria-label="Activer le mode clair" aria-pressed="false"><span aria-hidden="true">☼</span><span data-theme-label>Mode clair</span></button>
          <span class="qxn-avatar" aria-label="Utilisateur connecté"></span>
        </div>
      </header>
      <section class="qxn-content" aria-live="polite"></section>
      <footer class="qxn-footer">QUALEXA NETWORK · VERSION ${escapeHTML(NETWORK_VERSION)} · Un réseau professionnel dédié à l'industrie pharmaceutique.</footer>
    </main>`;
  container.replaceChildren(shell);

  // Permet de quitter Q-NETWORK et de restaurer le portail sans recharger la page.
  shell.querySelector("[data-portal-back]").addEventListener("click", () => container.dispatchEvent(new CustomEvent("network:back", { bubbles: true })));
  const nav = shell.querySelector(".qxn-nav");
  const content = shell.querySelector(".qxn-content");
  const pageTitle = shell.querySelector(".qxn-page-title");
  const contextLabel = shell.querySelector(".qxn-context");
  const notifButton = shell.querySelector(".qxn-notifications");
  const notifCount = shell.querySelector(".qxn-notif-count");
  const avatar = shell.querySelector(".qxn-avatar");
  const themeToggle = shell.querySelector("[data-theme-toggle]");
  const themeLabel = shell.querySelector("[data-theme-label]");

  // Bascule entre les deux thèmes sans stockage local ni modification des données métier.
  themeToggle.addEventListener("click", () => {
    const isLight = shell.dataset.theme !== "light";
    shell.dataset.theme = isLight ? "light" : "dark";
    themeToggle.setAttribute("aria-pressed", String(isLight));
    themeToggle.setAttribute("aria-label", isLight ? "Activer le mode sombre" : "Activer le mode clair");
    themeLabel.textContent = isLight ? "Mode sombre" : "Mode clair";
    themeToggle.querySelector("[aria-hidden]").textContent = isLight ? "☾" : "☼";
  });

  // Les données d'identité et d'organisation affichées proviennent exclusivement de CORE.
  const displayName = user?.full_name || user?.name || user?.username || "Utilisateur connecté";
  const organizationName = organization?.name || organization?.legal_name || "Contexte professionnel CORE";
  contextLabel.textContent = organizationName;
  avatar.textContent = displayName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase() || "Q";
  avatar.title = displayName;

  /** Reconstruit la navigation et expose la page active aux technologies d'assistance. */
  function renderNavigation() {
    nav.replaceChildren();
    for (const section of NAVIGATION) {
      const group = element("div", "qxn-nav-group");
      group.append(element("p", "qxn-nav-label", section.group));
      for (const item of section.items) {
        const button = element("button", "qxn-nav-item" + (item.id === activePage ? " active" : ""));
        button.type = "button";
        button.dataset.page = item.id;
        if (item.id === activePage) button.setAttribute("aria-current", "page");
        const icon = element("span", "qxn-nav-icon", item.icon);
        const label = element("span", "", item.label);
        button.append(icon, label);
        group.append(button);
      }
      nav.append(group);
    }
  }

  /** Affiche les espaces NETWORK et vérifie leur disponibilité via les API métier réelles. */
  function renderDashboard() {
    const notifications = core.getNotifications();
    notifCount.textContent = String(notifications.filter(item => !item.readAt).length);
    const welcome = element("section", "qxn-welcome");
    welcome.append(
      element("span", "qxn-eyebrow", "VOTRE ESPACE PROFESSIONNEL"),
      element("h2", "", "Bienvenue sur QUALEXA NETWORK"),
      element("p", "", "Une vision centralisée des annuaires, opportunités et communautés professionnelles.")
    );

    const overview = element("section", "qxn-dashboard-overview");
    overview.append(
      element("div", "qxn-dashboard-heading", "ÉTAT DES ESPACES"),
      element("p", "qxn-dashboard-caption", "Disponibilité vérifiée auprès des services métier connectés. Aucun indicateur n'est calculé à partir de données simulées.")
    );
    const services = [
      { id: "companies", label: "Entreprises", description: "Annuaire professionnel", adapter: companies, service: companyService },
      { id: "experts", label: "Experts", description: "Compétences & prestations", adapter: experts, service: expertService },
      { id: "suppliers", label: "Fournisseurs", description: "Produits & services", adapter: suppliers, service: supplierService },
      { id: "laboratories", label: "Laboratoires", description: "Analyses & capacités", adapter: laboratories, service: laboratoryService },
      { id: "marketplace", label: "Marketplace", description: "Consultations & devis", adapter: quoteRequests, service: quoteService },
      { id: "missions", label: "Missions", description: "Opportunités professionnelles", adapter: missions, service: missionService },
      { id: "jobs", label: "Recrutement", description: "Offres & candidatures", adapter: jobs, service: jobService },
      { id: "groups", label: "Communautés", description: "Groupes professionnels", adapter: groups, service: groupService },
      { id: "events", label: "Événements", description: "Congrès & séminaires", adapter: events, service: eventService }
    ];
    const grid = element("div", "qxn-overview-grid qxn-service-grid");
    const checks = [];
    for (const item of services) {
      const card = element("article", "qxn-overview-card qxn-service-card");
      card.append(
        element("span", "qxn-card-number", "Q-NETWORK"),
        element("h3", "", item.label),
        element("p", "", item.description)
      );
      const state = element("span", "qxn-service-state", item.service ? "Vérification en cours…" : "Service non raccordé");
      state.dataset.serviceState = item.id;
      state.setAttribute("role", "status");
      card.append(state);
      const link = element("button", "qxn-card-link", "Ouvrir l'espace →");
      link.type = "button";
      link.dataset.page = item.id;
      card.append(link);
      grid.append(card);
      if (item.service) {
        checks.push(
          Promise.resolve()
            .then(() => item.adapter.list({}, { page: 1, pageSize: 1 }))
            .then(response => ({ id: item.id, state: getNetworkDashboardServiceState(response) }))
            .catch(error => {
              console.error("[NETWORK] Contrôle de disponibilité impossible pour " + item.id + ".", error);
              return { id: item.id, state: { connected: false, total: null } };
            })
        );
      }
    }
    overview.append(grid);

    const lower = element("div", "qxn-dashboard-lower");
    const feed = element("section", "qxn-panel");
    feed.append(
      element("div", "qxn-panel-head", "Actualités du réseau"),
      element("div", "qxn-empty", "Le flux de publications sera disponible lorsqu'un service de publication sera raccordé.")
    );
    const opportunities = element("section", "qxn-panel");
    opportunities.append(
      element("div", "qxn-panel-head", "Activité professionnelle"),
      element("div", "qxn-empty", "Les activités détaillées seront affichées à partir des événements réellement transmis par les services métier.")
    );
    lower.append(feed, opportunities);
    content.replaceChildren(welcome, overview, lower);

    // Les contrôles asynchrones ne mettent à jour que les cartes du tableau de bord encore présentes.
    Promise.all(checks).then(results => {
      for (const result of results) {
        const stateNode = content.querySelector('[data-service-state="' + result.id + '"]');
        if (!stateNode) continue;
        if (!result.state.connected) {
          stateNode.textContent = "Service indisponible";
          stateNode.dataset.state = "unavailable";
          continue;
        }
        stateNode.textContent = result.state.total === null
          ? "Service opérationnel · volume non communiqué"
          : result.state.total + " enregistrement(s) déclaré(s)";
        stateNode.dataset.state = "connected";
      }
    });
  }

  // Le compte, le profil personnel et la messagerie sont gérés dans l’espace QUALEXA CORE,
  // jamais dans NETWORK. NETWORK ne conserve que les données métier de ses membres.

  function renderNotifications() {
    const notifications = core.getNotifications().sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "SERVICES TRANSVERSAUX · CORE"),
      element("h2", "", "Notifications"),
      element("p", "", "Notifications transmises par les solutions QUALEXA via le service commun CORE.")
    );
    const markAll = element("button", "qxn-mark-all", "Tout marquer comme lu");
    markAll.type = "button";
    markAll.dataset.markAllNotifications = "true";
    markAll.disabled = !notifications.some(item => !item.readAt);
    heading.append(markAll);
    const list = element("div", "qxn-notification-list");
    if (!notifications.length) {
      list.append(element("div", "qxn-empty", "Aucune notification disponible dans CORE."));
    } else {
      for (const item of notifications) {
        const row = element("article", "qxn-notification-item" + (!item.readAt ? " unread" : ""));
        const body = element("div", "qxn-notification-body");
        body.append(
          element("b", "", item.title || "Notification QUALEXA"),
          element("p", "", item.message || ""),
          element("small", "", item.createdAt ? new Date(item.createdAt).toLocaleString() : "")
        );
        row.append(element("span", "qxn-notification-indicator"), body);
        if (!item.readAt) {
          const markRead = element("button", "qxn-mark-read", "Marquer comme lu");
          markRead.type = "button";
          markRead.dataset.markNotification = item.id;
          row.append(markRead);
        }
        list.append(row);
      }
    }
    content.replaceChildren(heading, list);
    notifCount.textContent = String(notifications.filter(item => !item.readAt).length);
  }

  /** Affiche les résultats de recherche et relie chaque fiche au bon annuaire métier. */
  function renderSearch() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "RECHERCHE TRANSVERSALE · NETWORK"),
      element("h2", "", "Recherche professionnelle"),
      element("p", "", "Rechercher des entreprises, experts, fournisseurs, laboratoires, missions, offres d’emploi, événements et ressources.")
    );
    const form = element("form", "qxn-search-form");
    const input = element("input", "qxn-search-input");
    input.type = "search";
    input.name = "query";
    input.placeholder = "Nom, compétence, activité, prestation…";
    input.setAttribute("aria-label", "Terme de recherche");
    input.minLength = 2;
    const submit = element("button", "qxn-search-submit", "Rechercher");
    submit.type = "submit";
    form.append(input, submit);
    const status = element("p", "qxn-search-status");
    status.setAttribute("role", "status");
    const results = element("div", "qxn-search-results");
    results.setAttribute("aria-live", "polite");
    if (!searchService) {
      status.textContent = "Service de recherche non raccordé dans cet environnement. Aucun résultat fictif n'est affiché.";
      submit.disabled = true;
      input.disabled = true;
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const query = input.value.trim();
      if (query.length < 2) {
        status.textContent = "Saisis au moins deux caractères.";
        return;
      }
      submit.disabled = true;
      status.textContent = "Recherche en cours…";
      results.replaceChildren();
      try {
        const response = await search.search(query, {}, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? `${items.length} résultat(s) retourné(s).` : "Aucun résultat pour cette recherche.";
        for (const item of items) {
          const card = element("article", "qxn-search-result");
          card.append(
            element("b", "", item.title || item.name || "Résultat professionnel"),
            element("span", "", item.category || item.type || "Réseau professionnel"),
            element("p", "", item.description || "")
          );
          // Le résolveur associe chaque type métier à son gestionnaire de fiche.
          const target = getNetworkSearchResultTarget(item);
          if (target) {
            const detailButton = element("button", "qxn-company-open", target.label);
            detailButton.type = "button";
            detailButton.dataset[target.dataKey] = target.id;
            card.append(detailButton);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "La recherche n'a pas pu aboutir. Vérifie la disponibilité du service et réessaie.";
        console.error("[NETWORK] Échec de la recherche globale.", error);
      } finally {
        submit.disabled = false;
      }
    });
    content.replaceChildren(heading, form, status, results);
  }


  function renderPreferences() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "CONFIGURATION PERSONNELLE · NETWORK"),
      element("h2", "", "Préférences"),
      element("p", "", "Paramètres d'affichage, de langue, de recherche et de visibilité de ton espace professionnel.")
    );
    const form = element("form", "qxn-preferences-form");
    const status = element("p", "qxn-search-status");
    const fields = [
      ["language", "Langue de l'interface", "select", [["fr", "Français"], ["en", "English"], ["ar", "العربية"]]],
      ["profileVisibility", "Visibilité du profil", "select", [["public", "Public"], ["connections", "Connexions uniquement"], ["private", "Privé"]]],
      ["emailNotifications", "Notifications par e-mail", "checkbox", []],
      ["showRecommendations", "Afficher les recommandations", "checkbox", []]
    ];
    const controls = new Map();
    if (!preferencesService) {
      status.textContent = "Service de préférences non raccordé. Les paramètres ne sont pas modifiables tant que la persistance sécurisée n'est pas disponible.";
    } else {
      status.textContent = "Chargement des préférences…";
      preferencesAdapter.get().then(values => {
        for (const [key, , type] of fields) {
          const control = controls.get(key);
          if (!control) continue;
          if (type === "checkbox") control.checked = Boolean(values?.[key]);
          else if (values?.[key] != null) control.value = values[key];
        }
        status.textContent = "Préférences chargées depuis le service applicatif.";
      }).catch(error => {
        status.textContent = "Impossible de charger les préférences.";
        console.error("[NETWORK] Chargement des préférences impossible.", error);
      });
    }
    for (const [key, labelText, type, options] of fields) {
      const label = element("label", "qxn-preference-field");
      label.append(element("span", "", labelText));
      let control;
      if (type === "select") {
        control = element("select", "qxn-preference-control");
        for (const [value, text] of options) {
          const option = element("option", "", text);
          option.value = value;
          control.append(option);
        }
      } else {
        control = element("input", "qxn-preference-checkbox");
        control.type = "checkbox";
      }
      control.name = key;
      control.disabled = !preferencesService;
      controls.set(key, control);
      label.append(control);
      form.append(label);
    }
    const save = element("button", "qxn-search-submit", "Enregistrer les préférences");
    save.type = "submit";
    save.disabled = !preferencesService;
    form.append(save);
    form.addEventListener("submit", async event => {
      event.preventDefault();
      const values = {};
      for (const [key, , type] of fields) {
        const control = controls.get(key);
        values[key] = type === "checkbox" ? control.checked : control.value;
      }
      save.disabled = true;
      status.textContent = "Enregistrement…";
      try {
        await preferencesAdapter.update(values);
        status.textContent = "Préférences enregistrées.";
      } catch (error) {
        status.textContent = "Échec de l'enregistrement. Les préférences n'ont pas été confirmées.";
        console.error("[NETWORK] Enregistrement des préférences impossible.", error);
      } finally {
        save.disabled = false;
      }
    });
    content.replaceChildren(heading, form, status);
  }

  async function openContextSwitcher() {
    if (!contextService) return;
    const panel = element("div", "qxn-context-panel");
    panel.append(element("b", "", "Sélection du contexte professionnel"));
    const status = element("p", "qxn-search-status", "Chargement des contextes CORE…");
    const select = element("select", "qxn-preference-control");
    select.setAttribute("aria-label", "Contexte professionnel");
    const confirm = element("button", "qxn-search-submit", "Activer ce contexte");
    confirm.type = "button";
    confirm.disabled = true;
    panel.append(select, confirm, status);
    content.replaceChildren(panel);
    try {
      const contexts = await contextAdapter.getAvailableContexts();
      if (!Array.isArray(contexts) || !contexts.length) {
        status.textContent = "Aucun contexte professionnel n'est disponible dans CORE.";
        return;
      }
      for (const item of contexts) {
        if (!item?.id) continue;
        const option = element("option", "", item.name || item.label || item.id);
        option.value = item.id;
        select.append(option);
      }
      confirm.disabled = !select.options.length;
      status.textContent = "Sélectionne un contexte proposé par CORE.";
      confirm.addEventListener("click", async () => {
        confirm.disabled = true;
        status.textContent = "Changement de contexte en cours…";
        try {
          await contextAdapter.setActiveContext(select.value);
          const refreshed = core.getExecutionContext();
          contextLabel.textContent = refreshed.organization?.name || refreshed.organization?.legal_name || "Contexte professionnel CORE";
          status.textContent = "Contexte activé par CORE.";
          navigate("dashboard");
        } catch (error) {
          status.textContent = "CORE n'a pas confirmé le changement de contexte.";
          console.error("[NETWORK] Changement de contexte refusé ou indisponible.", error);
        } finally {
          confirm.disabled = false;
        }
      });
    } catch (error) {
      status.textContent = "Impossible de récupérer les contextes disponibles depuis CORE.";
      console.error("[NETWORK] Lecture des contextes CORE impossible.", error);
    }
  }

  /** Affiche l'annuaire des entreprises à partir du service métier raccordé. */
  async function renderCompaniesDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "ANNUAIRE PROFESSIONNEL · V2.3"),
      element("h2", "", "Entreprises pharmaceutiques"),
      element("p", "", "Découvrir les organisations, leurs activités, capacités industrielles, produits et services.")
    );
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search";
    query.placeholder = "Nom de l'entreprise ou mot-clé";
    query.setAttribute("aria-label", "Rechercher une entreprise");
    const country = element("input", "qxn-search-input");
    country.type = "text";
    country.placeholder = "Pays";
    country.setAttribute("aria-label", "Filtrer par pays");
    const sector = element("input", "qxn-search-input");
    sector.type = "text";
    sector.placeholder = "Secteur / activité";
    sector.setAttribute("aria-label", "Filtrer par secteur ou activité");
    const submit = element("button", "qxn-search-submit", "Rechercher");
    submit.type = "submit";
    form.append(query, country, sector, submit);
    const status = element("p", "qxn-search-status");
    status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results");
    results.setAttribute("aria-live", "polite");
    if (!companyService) {
      status.textContent = "Le service persistant de l'annuaire entreprises n'est pas raccordé. La consultation est désactivée ; aucune entreprise fictive n'est affichée.";
      for (const control of [query, country, sector, submit]) control.disabled = true;
    } else {
      status.textContent = "Recherche disponible via le service métier entreprises.";
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!companyService) return;
      submit.disabled = true;
      status.textContent = "Chargement des entreprises…";
      results.replaceChildren();
      try {
        const response = await companies.list({
          query: query.value.trim(),
          country: country.value.trim(),
          sector: sector.value.trim()
        }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length
          ? `${items.length} entreprise(s) affichée(s) — page 1.`
          : "Aucune entreprise ne correspond aux critères.";
        for (const company of items) {
          const card = element("article", "qxn-directory-card");
          card.append(
            element("h3", "", company.name || company.legalName || "Entreprise sans nom"),
            element("span", "", [company.country, company.sector].filter(Boolean).join(" · ") || "Informations complémentaires non renseignées"),
            element("p", "", formatNetworkDirectoryValue(company.description || company.activities))
          );
          // Ouvre la fiche complète via le gestionnaire centralisé de navigation métier.
          if (company.id) {
            const open = element("button", "qxn-company-open", "Consulter l'entreprise →");
            open.type = "button";
            open.dataset.companyId = company.id;
            card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger l'annuaire entreprises. Vérifie le service et réessaie.";
        console.error("[NETWORK] Lecture de l'annuaire entreprises impossible.", error);
      } finally {
        submit.disabled = false;
      }
    });
    content.replaceChildren(heading, form, status, results);
    if (companyService) form.requestSubmit?.();
  }



  /** Affiche l'annuaire des experts uniquement depuis l'API métier raccordée. */


  /** Annuaire laboratoires : résultats et capacités issus du service métier. */
  async function renderLaboratoriesDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(element("span", "qxn-eyebrow", "QUALEXA NETWORK · LABORATORIES · V2.3.4"), element("h2", "", "Annuaire des laboratoires"), element("p", "", "Identifier les laboratoires de contrôle qualité, microbiologie, analyses et essais spécialisés."));
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input"); query.type = "search"; query.placeholder = "Laboratoire, méthode ou analyse"; query.setAttribute("aria-label", "Rechercher un laboratoire");
    const country = element("input", "qxn-search-input"); country.placeholder = "Pays"; country.setAttribute("aria-label", "Filtrer les laboratoires par pays");
    const category = element("select", "qxn-search-input"); category.setAttribute("aria-label", "Filtrer les laboratoires par domaine");
    for (const pair of [["", "Tous les domaines"], ["quality-control", "Contrôle qualité"], ["microbiology", "Microbiologie"], ["chemical-analysis", "Analyses physico-chimiques"], ["stability", "Études de stabilité"], ["environmental", "Contrôle environnemental"], ["clinical", "Analyses spécialisées"]]) {
      const option = element("option", "", pair[1]); option.value = pair[0]; category.append(option);
    }
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit";
    form.append(query, country, category, submit);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results"); results.setAttribute("aria-live", "polite");
    if (!laboratoryService) {
      status.textContent = "Le service persistant des laboratoires n'est pas raccordé. Aucun laboratoire fictif n'est affiché.";
      for (const control of [query, country, category, submit]) control.disabled = true;
    } else status.textContent = "Annuaire laboratoires prêt : recherche via le service métier.";
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!laboratoryService) return;
      submit.disabled = true; status.textContent = "Recherche des laboratoires…"; results.replaceChildren();
      try {
        const response = await laboratories.list({ query: query.value.trim(), country: country.value.trim(), category: category.value }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? items.length + " laboratoire(s) retourné(s)." : "Aucun laboratoire ne correspond aux critères.";
        for (const lab of items) {
          const card = element("article", "qxn-directory-card");
          card.append(element("h3", "", lab.name || lab.legalName || "Laboratoire"), element("span", "", [lab.country, lab.category || lab.specialty].filter(Boolean).join(" · ") || "Profil laboratoire"), element("p", "", formatNetworkDirectoryValue(lab.description || lab.capabilitiesSummary)));
          if (lab.id) { const open = element("button", "qxn-company-open", "Consulter le laboratoire →"); open.type = "button"; open.dataset.laboratoryId = lab.id; card.append(open); }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger l'annuaire laboratoires. Vérifie le service et les autorisations.";
        console.error("[NETWORK] Lecture de l'annuaire laboratoires impossible.", error);
      } finally { submit.disabled = false; }
    });
    content.replaceChildren(heading, form, status, results);
    if (laboratoryService) form.requestSubmit?.();
  }

  /** Fiche laboratoire : méthodes, équipements, accréditations déclarées et contacts. */
  async function renderLaboratoryProfile(laboratoryId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour à l'annuaire laboratoires"); back.type = "button";
    back.addEventListener("click", () => navigate("laboratories"));
    const status = element("p", "qxn-search-status", "Chargement de la fiche laboratoire…");
    panel.append(back, status); content.replaceChildren(panel);
    try {
      const lab = await laboratories.getById(laboratoryId);
      if (!lab || typeof lab !== "object") { status.textContent = "Aucune fiche laboratoire retournée par le service."; return; }
      const title = element("h2", "", lab.name || lab.legalName || "Laboratoire");
      const subtitle = element("p", "qxn-company-subtitle", [lab.country, lab.category || lab.specialty, lab.website].filter(Boolean).join(" · "));
      const details = element("div", "qxn-company-profile-grid");
      const sections = [["Présentation et domaines d'activité", lab.description || lab.activities], ["Méthodes analytiques", lab.methods || lab.analyticalMethods], ["Capacités et types d'analyses", lab.capabilities || lab.analysisTypes], ["Équipements et plateformes", lab.equipment || lab.instruments], ["Accréditations et certifications déclarées", lab.accreditations || lab.certifications], ["Coordonnées professionnelles", lab.businessContact || lab.contact]];
      for (const pair of sections) {
        const card = element("article", "qxn-company-detail-card"); card.append(element("h3", "", pair[0]));
        const value = pair[1];
        const display = formatNetworkDirectoryValue(value);
        card.append(element("p", "", display || "Information non renseignée.")); details.append(card);
      }
      const note = element("p", "qxn-lab-disclaimer", "Les accréditations et certifications sont affichées telles que déclarées par le laboratoire. Leur validité et leur portée doivent être vérifiées auprès de l'organisme émetteur.");
      panel.replaceChildren(back, title, subtitle, details, note); content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette fiche laboratoire. Vérifie les autorisations et le service métier.";
      console.error("[NETWORK] Lecture de la fiche laboratoire impossible.", error);
    }
  }

  /** Annuaire fournisseurs : données exclusivement issues du service métier. */
  async function renderSuppliersDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(element("span", "qxn-eyebrow", "QUALEXA NETWORK · FOURNISSEURS · V2.3.4"), element("h2", "", "Annuaire des fournisseurs"), element("p", "", "Rechercher des fournisseurs pharmaceutiques, leurs catalogues, capacités et services."));
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search"; query.placeholder = "Fournisseur, produit ou référence"; query.setAttribute("aria-label", "Rechercher un fournisseur, produit ou référence");
    const category = element("select", "qxn-search-input"); category.setAttribute("aria-label", "Filtrer les fournisseurs par catégorie");
    for (const pair of [["", "Toutes les catégories"], ["raw-materials", "Matières premières"], ["packaging", "Articles de conditionnement"], ["equipment", "Équipements"], ["reagents", "Réactifs et standards"], ["consumables", "Consommables"], ["services", "Services"]]) {
      const option = element("option", "", pair[1]); option.value = pair[0]; category.append(option);
    }
    const country = element("input", "qxn-search-input"); country.placeholder = "Pays"; country.setAttribute("aria-label", "Filtrer les fournisseurs par pays");
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit";
    form.append(query, category, country, submit);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results"); results.setAttribute("aria-live", "polite");
    if (!supplierService) {
      status.textContent = "Le service persistant fournisseurs n'est pas raccordé. Aucun fournisseur fictif n'est affiché.";
      for (const control of [query, category, country, submit]) control.disabled = true;
    } else status.textContent = "Annuaire fournisseurs prêt.";
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!supplierService) return;
      submit.disabled = true; status.textContent = "Recherche des fournisseurs…"; results.replaceChildren();
      try {
        const response = await suppliers.list({ query: query.value.trim(), category: category.value, country: country.value.trim() }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? items.length + " fournisseur(s) retourné(s)." : "Aucun fournisseur ne correspond aux critères.";
        for (const supplier of items) {
          const card = element("article", "qxn-directory-card");
          card.append(element("h3", "", supplier.name || supplier.legalName || "Fournisseur"), element("span", "", [supplier.country, supplier.category].filter(Boolean).join(" · ") || "Profil fournisseur"), element("p", "", formatNetworkDirectoryValue(supplier.description)));
          if (supplier.id) { const open = element("button", "qxn-company-open", "Consulter le fournisseur →"); open.type = "button"; open.dataset.supplierId = supplier.id; card.append(open); }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger l'annuaire fournisseurs. Vérifie le service et les autorisations.";
        console.error("[NETWORK] Lecture de l'annuaire fournisseurs impossible.", error);
      } finally { submit.disabled = false; }
    });
    content.replaceChildren(heading, form, status, results);
    if (supplierService) form.requestSubmit?.();
  }

  /** Fiche fournisseur avec catalogue renvoyé par l'API autorisée. */
  async function renderSupplierProfile(supplierId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour à l'annuaire fournisseurs"); back.type = "button";
    back.addEventListener("click", () => navigate("suppliers"));
    const status = element("p", "qxn-search-status", "Chargement de la fiche fournisseur…");
    panel.append(back, status); content.replaceChildren(panel);
    try {
      const supplier = await suppliers.getById(supplierId);
      if (!supplier || typeof supplier !== "object") { status.textContent = "Aucune fiche fournisseur retournée."; return; }
      const title = element("h2", "", supplier.name || supplier.legalName || "Fournisseur");
      const subtitle = element("p", "qxn-company-subtitle", [supplier.country, supplier.category, supplier.website].filter(Boolean).join(" · "));
      const details = element("div", "qxn-company-profile-grid");
      const sections = [["Présentation", supplier.description || supplier.activities], ["Catégories et spécialités", supplier.categories || supplier.specialties], ["Certifications et qualifications", supplier.certifications], ["Capacités et services", supplier.capabilities || supplier.services], ["Coordonnées professionnelles", supplier.businessContact || supplier.contact]];
      for (const pair of sections) {
        const card = element("article", "qxn-company-detail-card"); card.append(element("h3", "", pair[0]));
        const value = pair[1];
        const display = formatNetworkDirectoryValue(value);
        card.append(element("p", "", display || "Information non renseignée.")); details.append(card);
      }
      const catalog = element("article", "qxn-company-detail-card"); catalog.append(element("h3", "", "Catalogue produits et services"));
      const items = Array.isArray(supplier.catalog) ? supplier.catalog : (Array.isArray(supplier.products) ? supplier.products : []);
      if (!items.length) catalog.append(element("p", "", "Aucun article de catalogue communiqué par le service."));
      else {
        const list = element("ul", "qxn-supplier-catalog");
        for (const item of items) {
          const row = element("li", "");
          row.append(element("strong", "", typeof item === "string" ? item : formatNetworkDirectoryValue(item?.name || item?.title) || "Article"));
          row.append(element("span", "", typeof item === "object" && item ? [item.category, item.reference, item.description].map(formatNetworkDirectoryValue).filter(Boolean).join(" · ") : ""));
          list.append(row);
        }
        catalog.append(list);
      }
      details.append(catalog); panel.replaceChildren(back, title, subtitle, details); content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette fiche fournisseur. Vérifie les autorisations et le service métier.";
      console.error("[NETWORK] Lecture de la fiche fournisseur impossible.", error);
    }
  }

  /** Affiche l'annuaire des experts avec filtres et données du service métier. */
  async function renderExpertsDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "QUALEXA EXPERT NETWORK · V2.3.4"),
      element("h2", "", "Annuaire des experts"),
      element("p", "", "Identifier les compétences, expériences, certifications et prestations des professionnels du secteur pharmaceutique.")
    );
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search";
    query.placeholder = "Nom, compétence ou spécialité";
    query.setAttribute("aria-label", "Rechercher un expert");
    const country = element("input", "qxn-search-input");
    country.placeholder = "Pays";
    country.setAttribute("aria-label", "Filtrer par pays");
    const specialty = element("input", "qxn-search-input");
    specialty.placeholder = "Domaine d'expertise";
    specialty.setAttribute("aria-label", "Filtrer par domaine d'expertise");
    const submit = element("button", "qxn-search-submit", "Rechercher");
    submit.type = "submit";
    form.append(query, country, specialty, submit);
    const status = element("p", "qxn-search-status");
    status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results");
    results.setAttribute("aria-live", "polite");
    if (!expertService) {
      status.textContent = "Le service persistant de l'annuaire experts n'est pas raccordé. Aucun profil fictif n'est affiché.";
      for (const control of [query, country, specialty, submit]) control.disabled = true;
    } else {
      status.textContent = "Annuaire prêt : les résultats seront fournis par le service experts.";
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!expertService) return;
      submit.disabled = true;
      status.textContent = "Recherche des experts…";
      results.replaceChildren();
      try {
        const response = await experts.list({
          query: query.value.trim(),
          country: country.value.trim(),
          specialty: specialty.value.trim()
        }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? items.length + " profil(s) retourné(s)." : "Aucun expert ne correspond aux critères.";
        for (const expert of items) {
          const card = element("article", "qxn-directory-card");
          const name = [expert.firstName, expert.lastName].filter(Boolean).join(" ") || expert.name || "Expert";
          card.append(
            element("h3", "", name),
            element("span", "", [expert.country, expert.specialty || expert.primaryExpertise].filter(Boolean).join(" · ") || "Profil professionnel"),
            element("p", "", formatNetworkDirectoryValue(expert.headline || expert.summary || expert.description))
          );
          if (expert.id) {
            const open = element("button", "qxn-company-open", "Consulter le profil →");
            open.type = "button";
            open.dataset.expertId = expert.id;
            card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger l'annuaire experts. Vérifie le service et les autorisations.";
        console.error("[NETWORK] Lecture de l'annuaire experts impossible.", error);
      } finally {
        submit.disabled = false;
      }
    });
    content.replaceChildren(heading, form, status, results);
    if (expertService) form.requestSubmit?.();
  }

  /** Charge les informations publiques autorisées d'un profil expert. */
  async function renderExpertProfile(expertId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour à l'annuaire experts");
    back.type = "button";
    back.addEventListener("click", () => navigate("experts"));
    const status = element("p", "qxn-search-status", "Chargement du profil expert…");
    panel.append(back, status);
    content.replaceChildren(panel);
    try {
      const expert = await experts.getById(expertId);
      if (!expert || typeof expert !== "object") {
        status.textContent = "Aucun profil expert n'a été retourné par le service.";
        return;
      }
      const name = [expert.firstName, expert.lastName].filter(Boolean).join(" ") || expert.name || "Expert";
      const title = element("h2", "", name);
      const subtitle = element("p", "qxn-company-subtitle", [expert.headline, expert.country, expert.availability].filter(Boolean).join(" · "));
      const sections = [
        ["Domaines d'expertise", expert.expertiseAreas || expert.specialties || expert.skills],
        ["Expérience professionnelle", expert.experience || expert.professionalExperience],
        ["Formation", expert.education],
        ["Certifications", expert.certifications],
        ["Prestations proposées", expert.services || expert.offerings],
        ["Portfolio et références", expert.portfolio || expert.references],
        ["Association professionnelle", expert.companyAssociation || expert.organization]
      ];
      const details = element("div", "qxn-company-profile-grid");
      for (const [label, value] of sections) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label));
        const displayValue = formatNetworkDirectoryValue(value);
        card.append(element("p", "", displayValue || "Information non renseignée."));
        details.append(card);
      }
      panel.replaceChildren(back, title, subtitle, details);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger ce profil. Vérifie les autorisations et le service métier.";
      console.error("[NETWORK] Lecture du profil expert impossible.", error);
    }
  }

  /** Charge et affiche la fiche détaillée d'une entreprise identifiée par son service métier. */
  async function renderCompanyProfile(companyId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour à l'annuaire");
    back.type = "button";
    back.addEventListener("click", () => navigate("companies"));
    const status = element("p", "qxn-search-status", "Chargement de la fiche entreprise…");
    panel.append(back, status);
    content.replaceChildren(panel);
    try {
      const company = await companies.getById(companyId);
      if (!company || typeof company !== "object") {
        status.textContent = "Aucune fiche entreprise n'a été retournée par le service.";
        return;
      }
      const title = element("h2", "", company.name || company.legalName || "Entreprise");
      const subtitle = element("p", "qxn-company-subtitle", [company.country, company.sector, company.website].filter(Boolean).join(" · "));
      const sections = [
        ["Présentation", company.description || company.activities],
        ["Capacités industrielles", company.industrialCapabilities || company.capabilities],
        ["Produits et services", company.productsAndServices || company.products || company.services],
        ["Certifications", company.certifications],
        ["Coordonnées professionnelles", company.businessContact || company.contact]
      ];
      const details = element("div", "qxn-company-profile-grid");
      for (const [label, value] of sections) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label));
        const displayValue = formatNetworkDirectoryValue(value);
        card.append(element("p", "", displayValue || "Information non renseignée."));
        details.append(card);
      }
      panel.replaceChildren(back, title, subtitle, details);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette fiche entreprise. Vérifie les autorisations et le service métier.";
      console.error("[NETWORK] Lecture de la fiche entreprise impossible.", error);
    }
  }



  /** Affiche les demandes de consultation et de devis du Marketplace depuis le service persistant. */
  async function renderMarketplaceDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "QUALEXA NETWORK · MARKETPLACE"),
      element("h2", "", "Marketplace professionnel"),
      element("p", "", "Consulter les demandes professionnelles, proposer une réponse et publier un besoin de consultation ou de devis.")
    );
    const actions = element("div", "qxn-mission-actions");
    const create = element("button", "qxn-search-submit", "Publier une demande");
    create.type = "button";
    create.disabled = !quoteService || typeof quoteService.create !== "function";
    create.addEventListener("click", () => renderMarketplaceRequestForm());
    actions.append(create);

    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search"; query.placeholder = "Produit, prestation ou besoin";
    query.setAttribute("aria-label", "Rechercher une demande Marketplace");
    const category = element("input", "qxn-search-input");
    category.placeholder = "Domaine / catégorie";
    category.setAttribute("aria-label", "Filtrer par domaine ou catégorie");
    const country = element("input", "qxn-search-input");
    country.placeholder = "Pays";
    country.setAttribute("aria-label", "Filtrer par pays");
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit";
    form.append(query, category, country, submit);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results"); results.setAttribute("aria-live", "polite");

    if (!quoteService) {
      status.textContent = "Le service persistant des demandes Marketplace n'est pas raccordé. Aucune demande fictive n'est affichée.";
      for (const control of [query, category, country, submit, create]) control.disabled = true;
    } else status.textContent = "Les demandes sont chargées depuis le service Marketplace autorisé.";

    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!quoteService) return;
      submit.disabled = true; status.textContent = "Recherche des demandes…"; results.replaceChildren();
      try {
        const response = await quoteRequests.list({
          query: query.value.trim(), category: category.value.trim(), country: country.value.trim()
        }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? items.length + " demande(s) retournée(s)." : "Aucune demande ne correspond aux critères.";
        for (const request of items) {
          const card = element("article", "qxn-directory-card");
          card.append(
            element("h3", "", request.title || "Demande sans titre"),
            element("span", "", [request.category, request.country, request.status].filter(Boolean).join(" · ") || "Demande Marketplace"),
            element("p", "", formatNetworkDirectoryValue(request.description || request.summary))
          );
          if (request.id) {
            const open = element("button", "qxn-company-open", "Consulter et répondre →");
            open.type = "button"; open.dataset.marketplaceRequestId = request.id; card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger les demandes Marketplace. Vérifie le service et les autorisations.";
        console.error("[NETWORK] Lecture du Marketplace impossible.", error);
      } finally { submit.disabled = false; }
    });

    content.replaceChildren(heading, actions, form, status, results);
    if (quoteService) form.requestSubmit?.();
  }

  /** Prépare une demande Marketplace et laisse le service serveur contrôler sa publication. */
  function renderMarketplaceRequestForm() {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour au Marketplace"); back.type = "button";
    back.addEventListener("click", () => navigate("marketplace"));
    const form = element("form", "qxn-mission-form");
    const titleLabel = element("label", "qxn-preference-field", "Objet de la demande");
    const title = element("input", "qxn-preference-control"); title.required = true; title.maxLength = 180; titleLabel.append(title);
    const categoryLabel = element("label", "qxn-preference-field", "Domaine / catégorie");
    const category = element("input", "qxn-preference-control"); category.maxLength = 120; categoryLabel.append(category);
    const countryLabel = element("label", "qxn-preference-field", "Pays / localisation");
    const country = element("input", "qxn-preference-control"); country.maxLength = 120; countryLabel.append(country);
    const descriptionLabel = element("label", "qxn-preference-field", "Description du besoin et exigences");
    const description = element("textarea", "qxn-preference-control"); description.required = true; description.maxLength = 10000; description.rows = 7; descriptionLabel.append(description);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const save = element("button", "qxn-search-submit", "Publier la demande"); save.type = "submit";
    const canCreate = Boolean(quoteService && typeof quoteService.create === "function");
    save.disabled = !canCreate;
    if (!canCreate) status.textContent = "Publication indisponible : service Marketplace non raccordé.";
    form.append(titleLabel, categoryLabel, countryLabel, descriptionLabel, save);
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!canCreate) return;
      save.disabled = true; status.textContent = "Publication de la demande…";
      try {
        const created = await quoteRequests.create({
          title: title.value.trim(), category: category.value.trim(),
          country: country.value.trim() || null, description: description.value.trim()
        });
        status.textContent = "Le service a confirmé la publication de la demande.";
        if (created?.id) await renderMarketplaceRequestProfile(created.id);
        else navigate("marketplace");
      } catch (error) {
        status.textContent = "La demande n'a pas été publiée. Vérifie les champs, les autorisations et le service.";
        console.error("[NETWORK] Publication Marketplace impossible.", error);
      } finally { save.disabled = false; }
    });
    panel.append(back, element("h2", "", "Publier une demande Marketplace"), form, status);
    content.replaceChildren(panel);
  }

  /** Affiche une demande Marketplace et transmet les réponses au service métier. */
  async function renderMarketplaceRequestProfile(requestId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour au Marketplace"); back.type = "button";
    back.addEventListener("click", () => navigate("marketplace"));
    const status = element("p", "qxn-search-status", "Chargement de la demande…");
    panel.append(back, status); content.replaceChildren(panel);
    try {
      const request = await quoteRequests.getById(requestId);
      if (!request || typeof request !== "object") { status.textContent = "Aucune demande retournée par le service."; return; }
      const details = element("div", "qxn-company-profile-grid");
      for (const [label, value] of [
        ["Description du besoin", request.description || request.summary],
        ["Domaine / catégorie", request.category],
        ["Localisation", request.country || request.location],
        ["Statut", request.status],
        ["Organisation émettrice", request.organizationName || request.companyName],
        ["Date de publication", request.createdAt || request.publishedAt]
      ]) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label), element("p", "", formatNetworkDirectoryValue(value) || "Information non renseignée."));
        details.append(card);
      }
      const responseForm = element("form", "qxn-mission-form");
      responseForm.append(element("h3", "", "Répondre à la demande"));
      const messageLabel = element("label", "qxn-preference-field", "Proposition / message");
      const message = element("textarea", "qxn-preference-control"); message.required = true; message.maxLength = 10000; message.rows = 6; messageLabel.append(message);
      const amountLabel = element("label", "qxn-preference-field", "Montant indicatif (facultatif)");
      const amount = element("input", "qxn-preference-control"); amount.maxLength = 80; amountLabel.append(amount);
      const responseStatus = element("p", "qxn-search-status"); responseStatus.setAttribute("role", "status");
      const send = element("button", "qxn-search-submit", "Envoyer la réponse"); send.type = "submit";
      const closed = isNetworkRecordClosed(request.status);
      const canRespond = Boolean(quoteService && typeof quoteService.respond === "function" && !closed);
      send.disabled = !canRespond;
      if (!canRespond) responseStatus.textContent = "Réponse indisponible : demande clôturée ou service de réponse non raccordé.";
      responseForm.append(messageLabel, amountLabel, send, responseStatus);
      responseForm.addEventListener("submit", async event => {
        event.preventDefault(); if (!canRespond) return;
        send.disabled = true; responseStatus.textContent = "Transmission de la réponse…";
        try {
          await quoteRequests.respond(requestId, { message: message.value.trim(), amount: amount.value.trim() || null });
          responseStatus.textContent = "Le service a confirmé la transmission de la réponse.";
          responseForm.reset();
        } catch (error) {
          responseStatus.textContent = "La réponse n'a pas été confirmée. Vérifie les autorisations et réessaie.";
          console.error("[NETWORK] Réponse Marketplace impossible.", error);
        } finally { send.disabled = false; }
      });
      panel.replaceChildren(back, element("h2", "", request.title || "Demande Marketplace"), details, responseForm);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette demande Marketplace. Vérifie le service et les autorisations.";
      console.error("[NETWORK] Lecture de la demande Marketplace impossible.", error);
    }
  }

  /** Annuaire des missions : publication et candidatures via le service persistant. */
  async function renderMissionsDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "QUALEXA NETWORK · MARKETPLACE · V2.4.0"),
      element("h2", "", "Missions professionnelles"),
      element("p", "", "Découvrir les missions pharmaceutiques, consulter leurs conditions et soumettre une candidature.")
    );
    const actions = element("div", "qxn-mission-actions");
    const publish = element("button", "qxn-search-submit", "Publier une mission");
    publish.type = "button";
    publish.disabled = !missionService || typeof missionService.create !== "function";
    publish.addEventListener("click", () => renderMissionForm());
    actions.append(publish);
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input"); query.type = "search"; query.placeholder = "Titre, compétence ou description";
    const category = element("input", "qxn-search-input"); category.placeholder = "Domaine / catégorie";
    const country = element("input", "qxn-search-input"); country.placeholder = "Pays";
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit";
    form.append(query, category, country, submit);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results"); results.setAttribute("aria-live", "polite");
    if (!missionService) {
      status.textContent = "Le service persistant des missions n'est pas raccordé. Publication, consultation et candidatures sont indisponibles.";
      for (const control of [query, category, country, submit]) control.disabled = true;
    } else status.textContent = "Les missions seront chargées depuis le service métier autorisé.";
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!missionService) return;
      submit.disabled = true; status.textContent = "Chargement des missions…"; results.replaceChildren();
      try {
        const response = await missions.list({ query: query.value.trim(), category: category.value.trim(), country: country.value.trim() }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? items.length + " mission(s) retournée(s)." : "Aucune mission ne correspond aux critères.";
        for (const mission of items) {
          const card = element("article", "qxn-directory-card");
          card.append(
            element("h3", "", mission.title || "Mission sans titre"),
            element("span", "", [mission.category, mission.country, mission.status].filter(Boolean).join(" · ") || "Mission professionnelle"),
            element("p", "", mission.summary || mission.description || "")
          );
          if (mission.id) {
            const open = element("button", "qxn-company-open", "Consulter la mission →");
            open.type = "button"; open.dataset.missionId = mission.id; card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger les missions. Vérifie le service et les autorisations CORE.";
        console.error("[NETWORK] Lecture des missions impossible.", error);
      } finally { submit.disabled = false; }
    });
    content.replaceChildren(heading, actions, form, status, results);
    if (missionService) form.requestSubmit?.();
  }

  /** Formulaire de publication ; la création n'est confirmée qu'après réponse serveur. */
  function renderMissionForm() {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour aux missions"); back.type = "button";
    back.addEventListener("click", () => navigate("missions"));
    const heading = element("h2", "", "Publier une mission");
    const form = element("form", "qxn-mission-form");
    const titleLabel = element("label", "qxn-preference-field", "Titre de la mission");
    const title = element("input", "qxn-preference-control"); title.name = "title"; title.required = true; title.maxLength = 180;
    titleLabel.append(title);
    const categoryLabel = element("label", "qxn-preference-field", "Domaine / catégorie");
    const category = element("input", "qxn-preference-control"); category.name = "category"; category.maxLength = 120; categoryLabel.append(category);
    const descriptionLabel = element("label", "qxn-preference-field", "Description et livrables attendus");
    const description = element("textarea", "qxn-preference-control"); description.name = "description"; description.required = true; description.rows = 6; descriptionLabel.append(description);
    const locationLabel = element("label", "qxn-preference-field", "Pays / localisation (facultatif)");
    const country = element("input", "qxn-preference-control"); country.name = "country"; country.maxLength = 120; locationLabel.append(country);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const save = element("button", "qxn-search-submit", "Publier la mission"); save.type = "submit";
    form.append(titleLabel, categoryLabel, descriptionLabel, locationLabel, save);
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!missionService) return;
      save.disabled = true; status.textContent = "Publication en cours…";
      try {
        const created = await missions.create({ title: title.value.trim(), category: category.value.trim(), description: description.value.trim(), country: country.value.trim() || null });
        status.textContent = "Le service a confirmé la création de la mission.";
        if (created?.id) renderMissionProfile(created.id);
        else navigate("missions");
      } catch (error) {
        status.textContent = "La mission n'a pas été publiée. Vérifie les champs, les autorisations et le service.";
        console.error("[NETWORK] Publication de mission refusée ou indisponible.", error);
      } finally { save.disabled = false; }
    });
    panel.append(back, heading, form, status); content.replaceChildren(panel);
  }

  /** Détail et candidature à une mission ; le serveur reste responsable des droits et doublons. */
  async function renderMissionProfile(missionId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour aux missions"); back.type = "button";
    back.addEventListener("click", () => navigate("missions"));
    const status = element("p", "qxn-search-status", "Chargement de la mission…");
    panel.append(back, status); content.replaceChildren(panel);
    try {
      const mission = await missions.getById(missionId);
      if (!mission || typeof mission !== "object") { status.textContent = "Aucune mission retournée par le service."; return; }
      const details = element("div", "qxn-company-profile-grid");
      const sections = [
        ["Description", mission.description || mission.summary],
        ["Domaine", mission.category],
        ["Localisation", mission.country || mission.location],
        ["Statut", mission.status],
        ["Échéance", mission.deadline],
        ["Organisation émettrice", mission.organizationName || mission.companyName]
      ];
      for (const [label, value] of sections) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label), element("p", "", formatNetworkDirectoryValue(value) || "Information non renseignée.")); details.append(card);
      }
      const applyForm = element("form", "qxn-mission-form");
      applyForm.append(element("h3", "", "Candidater à cette mission"));
      const messageLabel = element("label", "qxn-preference-field", "Message de candidature (facultatif)");
      const message = element("textarea", "qxn-preference-control"); message.rows = 4; messageLabel.append(message);
      const apply = element("button", "qxn-search-submit", "Envoyer ma candidature"); apply.type = "submit";
      const applyStatus = element("p", "qxn-search-status"); applyStatus.setAttribute("role", "status");
      applyForm.append(messageLabel, apply, applyStatus);
      const canApply = missionService && typeof missionService.apply === "function" && !isNetworkRecordClosed(mission.status);
      apply.disabled = !canApply;
      if (!canApply) applyStatus.textContent = "La candidature est indisponible dans cet environnement ou cette mission n'accepte plus de candidatures.";
      applyForm.addEventListener("submit", async event => {
        event.preventDefault(); if (!canApply) return;
        apply.disabled = true; applyStatus.textContent = "Envoi de la candidature…";
        try {
          await missions.apply(missionId, message.value);
          applyStatus.textContent = "Le service a confirmé la transmission de la candidature.";
        } catch (error) {
          applyStatus.textContent = "La candidature n'a pas été confirmée. Vérifie les autorisations et réessaie.";
          console.error("[NETWORK] Candidature mission impossible.", error);
        } finally { apply.disabled = false; }
      });
      panel.replaceChildren(back, element("h2", "", mission.title || "Mission professionnelle"), details, applyForm);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette mission. Vérifie les autorisations et le service.";
      console.error("[NETWORK] Lecture de la mission impossible.", error);
    }
  }


  /** Annuaire des offres d'emploi : aucune offre n'est fabriquée côté navigateur. */
  async function renderJobsDirectory() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "QUALEXA NETWORK · RECRUTEMENT · V2.4.2"),
      element("h2", "", "Offres d'emploi"),
      element("p", "", "Consulter les opportunités de l'industrie pharmaceutique et candidater depuis ton espace professionnel.")
    );
    const actions = element("div", "qxn-mission-actions");
    const publish = element("button", "qxn-search-submit", "Publier une offre");
    publish.type = "button";
    publish.disabled = !jobService || typeof jobService.create !== "function";
    publish.addEventListener("click", () => renderJobForm());
    actions.append(publish);
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input"); query.type = "search"; query.placeholder = "Poste, compétence ou mot-clé";
    const country = element("input", "qxn-search-input"); country.placeholder = "Pays";
    const discipline = element("input", "qxn-search-input"); discipline.placeholder = "Domaine / spécialité";
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit";
    form.append(query, country, discipline, submit);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results"); results.setAttribute("aria-live", "polite");
    if (!jobService) {
      status.textContent = "Le service de recrutement n'est pas raccordé. Les offres, publications et candidatures sont indisponibles ; aucune donnée fictive n'est affichée.";
      for (const control of [query, country, discipline, submit]) control.disabled = true;
    } else status.textContent = "Les offres sont chargées depuis le service de recrutement avec contrôle d'accès serveur.";
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!jobService) return;
      submit.disabled = true; status.textContent = "Recherche des offres…"; results.replaceChildren();
      try {
        const response = await jobs.list({ query: query.value.trim(), country: country.value.trim(), discipline: discipline.value.trim() }, { page: 1, pageSize: 20 });
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length + " offre(s) retournée(s).";
        for (const job of items) {
          const card = element("article", "qxn-directory-card");
          card.append(
            element("h3", "", job.title || "Offre sans intitulé"),
            element("span", "", [job.companyName, job.country, job.contractType, job.status].filter(Boolean).join(" · ") || "Offre professionnelle"),
            element("p", "", job.summary || job.description || "")
          );
          if (job.id) {
            const open = element("button", "qxn-company-open", "Consulter l'offre →");
            open.type = "button"; open.dataset.jobId = job.id; card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = "Impossible de charger les offres. Vérifie le service et les autorisations CORE.";
        console.error("[NETWORK] Chargement des offres impossible.", error);
      } finally { submit.disabled = false; }
    });
    content.replaceChildren(heading, actions, form, status, results);
    if (jobService) form.requestSubmit?.();
  }

  /** Publication d'une offre ; le serveur déduit l'organisation depuis le contexte CORE authentifié. */
  function renderJobForm() {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour au recrutement"); back.type = "button";
    back.addEventListener("click", () => navigate("jobs"));
    const form = element("form", "qxn-mission-form");
    const titleLabel = element("label", "qxn-preference-field", "Intitulé du poste");
    const title = element("input", "qxn-preference-control"); title.required = true; title.maxLength = 180; titleLabel.append(title);
    const disciplineLabel = element("label", "qxn-preference-field", "Domaine / spécialité");
    const discipline = element("input", "qxn-preference-control"); discipline.maxLength = 120; disciplineLabel.append(discipline);
    const countryLabel = element("label", "qxn-preference-field", "Pays / localisation");
    const country = element("input", "qxn-preference-control"); country.maxLength = 120; countryLabel.append(country);
    const contractLabel = element("label", "qxn-preference-field", "Type de contrat");
    const contract = element("select", "qxn-preference-control");
    for (const [value, label] of [["", "À préciser"], ["CDI", "CDI"], ["CDD", "CDD"], ["Stage", "Stage"], ["Freelance", "Freelance"], ["Mission", "Mission"]]) {
      const option = element("option", "", label); option.value = value; contract.append(option);
    }
    contractLabel.append(contract);
    const descriptionLabel = element("label", "qxn-preference-field", "Description, responsabilités et profil recherché");
    const description = element("textarea", "qxn-preference-control"); description.required = true; description.rows = 7; descriptionLabel.append(description);
    const status = element("p", "qxn-search-status"); status.setAttribute("role", "status");
    const save = element("button", "qxn-search-submit", "Publier l'offre"); save.type = "submit";
    const canCreate = Boolean(jobService && typeof jobService.create === "function");
    save.disabled = !canCreate;
    if (!canCreate) status.textContent = "Publication indisponible : service de recrutement non raccordé.";
    form.append(titleLabel, disciplineLabel, countryLabel, contractLabel, descriptionLabel, save);
    form.addEventListener("submit", async event => {
      event.preventDefault(); if (!canCreate) return;
      save.disabled = true; status.textContent = "Publication de l'offre…";
      try {
        const created = await jobs.create({ title: title.value.trim(), discipline: discipline.value.trim(), country: country.value.trim(), contractType: contract.value || null, description: description.value.trim() });
        status.textContent = "Le service a confirmé la publication de l'offre.";
        if (created?.id) await renderJobProfile(created.id); else navigate("jobs");
      } catch (error) {
        status.textContent = "L'offre n'a pas été publiée. Vérifie les champs, les autorisations et le service.";
        console.error("[NETWORK] Publication d'offre impossible.", error);
      } finally { save.disabled = false; }
    });
    panel.append(back, element("h2", "", "Publier une offre d'emploi"), form, status);
    content.replaceChildren(panel);
  }

  /** Fiche d'offre et candidature ; le serveur vérifie identité, statut et doublons. */
  async function renderJobProfile(jobId) {
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", "← Retour aux offres"); back.type = "button";
    back.addEventListener("click", () => navigate("jobs"));
    const status = element("p", "qxn-search-status", "Chargement de l'offre…");
    panel.append(back, status); content.replaceChildren(panel);
    try {
      const job = await jobs.getById(jobId);
      if (!job || typeof job !== "object") { status.textContent = "Aucune offre retournée par le service."; return; }
      const details = element("div", "qxn-company-profile-grid");
      for (const [label, value] of [
        ["Description", job.description || job.summary], ["Entreprise", job.companyName || job.organizationName],
        ["Domaine / spécialité", job.discipline], ["Localisation", job.country || job.location],
        ["Type de contrat", job.contractType], ["Statut", job.status], ["Date de publication", job.publishedAt]
      ]) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label), element("p", "", formatNetworkDirectoryValue(value) || "Information non renseignée.")); details.append(card);
      }
      const applyForm = element("form", "qxn-mission-form");
      applyForm.append(element("h3", "", "Déposer une candidature"));
      const noteLabel = element("label", "qxn-preference-field", "Message de motivation");
      const note = element("textarea", "qxn-preference-control"); note.rows = 5; note.maxLength = 5000; noteLabel.append(note);
      const cvLabel = element("label", "qxn-preference-field", "Référence du CV (document déjà enregistré dans le service documentaire)");
      const cv = element("input", "qxn-preference-control"); cv.maxLength = 180; cv.placeholder = "Référence documentaire sécurisée, si disponible"; cvLabel.append(cv);
      const applyStatus = element("p", "qxn-search-status"); applyStatus.setAttribute("role", "status");
      const apply = element("button", "qxn-search-submit", "Envoyer ma candidature"); apply.type = "submit";
      const canApply = Boolean(jobService && typeof jobService.apply === "function" && !isNetworkRecordClosed(job.status));
      apply.disabled = !canApply;
      if (!canApply) applyStatus.textContent = "Candidature indisponible : offre clôturée ou service de candidature non raccordé.";
      applyForm.append(noteLabel, cvLabel, apply, applyStatus);
      applyForm.addEventListener("submit", async event => {
        event.preventDefault(); if (!canApply) return;
        apply.disabled = true; applyStatus.textContent = "Transmission de la candidature…";
        try {
          await jobs.apply(jobId, { message: note.value.trim(), cvDocumentReference: cv.value.trim() || null });
          applyStatus.textContent = "Le service a confirmé la transmission de ta candidature.";
          applyForm.reset();
        } catch (error) {
          applyStatus.textContent = "La candidature n'a pas été confirmée. Vérifie les autorisations, la référence documentaire et réessaie.";
          console.error("[NETWORK] Candidature impossible.", error);
        } finally { apply.disabled = false; }
      });
      panel.replaceChildren(back, element("h2", "", job.title || "Offre d'emploi"), details, applyForm);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette offre. Vérifie les autorisations et le service.";
      console.error("[NETWORK] Détail d'offre impossible.", error);
    }
  }

  /** Consolide les opportunités des trois API existantes sans créer de stockage ni de contrat supplémentaire. */
  async function renderOpportunityCenter() {
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", "QUALEXA NETWORK · PILOTAGE"),
      element("h2", "", "Centre de pilotage des opportunités"),
      element("p", "", "Suivre les demandes Marketplace, les missions et les offres d’emploi depuis leurs services métier respectifs.")
    );
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search";
    query.placeholder = "Rechercher dans les opportunités";
    query.setAttribute("aria-label", "Rechercher dans les opportunités");
    const submit = element("button", "qxn-search-submit", "Actualiser");
    submit.type = "submit";
    form.append(query, submit);
    const status = element("p", "qxn-search-status", "Chargement des services métier…");
    status.setAttribute("role", "status");
    const summary = element("div", "qxn-opportunity-summary");
    const sections = element("div", "qxn-opportunity-sections");
    content.replaceChildren(heading, form, status, summary, sections);

    const sources = [
      { id: "marketplace", title: "Demandes de consultation & devis", noun: "demande", service: quoteService, adapter: quoteRequests, open: "Consulter la demande →", key: "marketplaceRequestId" },
      { id: "missions", title: "Missions professionnelles", noun: "mission", service: missionService, adapter: missions, open: "Consulter la mission →", key: "missionId" },
      { id: "jobs", title: "Offres d’emploi", noun: "offre", service: jobService, adapter: jobs, open: "Consulter l’offre →", key: "jobId" }
    ];

    form.addEventListener("submit", async event => {
      event.preventDefault();
      submit.disabled = true;
      status.textContent = "Actualisation des opportunités…";
      summary.replaceChildren();
      sections.replaceChildren();
      const results = await Promise.all(sources.map(async source => {
        if (!source.service || typeof source.service.list !== "function") {
          return { source, unavailable: true, items: [] };
        }
        try {
          const response = await source.adapter.list({ query: query.value.trim() }, { page: 1, pageSize: 50 });
          return { source, unavailable: false, items: Array.isArray(response?.items) ? response.items : [], total: response?.total ?? response?.totalCount ?? response?.count ?? null };
        } catch (error) {
          console.error("[NETWORK] Centre de pilotage : lecture impossible pour " + source.id + ".", error);
          return { source, unavailable: true, items: [] };
        }
      }));
      let available = 0;
      let recordCount = 0;
      for (const result of results) {
        const { source, items } = result;
        const section = element("section", "qxn-opportunity-section");
        const sectionHead = element("div", "qxn-opportunity-section-head");
        sectionHead.append(element("h3", "", source.title));
        const state = element("span", "qxn-service-state", result.unavailable ? "Service indisponible ou non raccordé" : "Service connecté");
        state.dataset.state = result.unavailable ? "unavailable" : "connected";
        sectionHead.append(state);
        section.append(sectionHead);
        if (result.unavailable) {
          section.append(element("p", "qxn-empty", "Les données de cet espace ne sont pas accessibles actuellement."));
        } else {
          available += 1;
          recordCount += items.length;
          const counts = summarizeNetworkOpportunityRecords(items);
          const metrics = element("div", "qxn-opportunity-metrics");
          metrics.append(
            element("span", "", items.length + " affiché(s)"),
            element("span", "", counts.open + " actif(s)"),
            element("span", "", counts.closed + " clôturé(s)"),
            element("span", "", counts.unknown + " sans statut")
          );
          section.append(metrics);
          if (result.total !== null && Number.isFinite(Number(result.total))) {
            section.append(element("p", "qxn-opportunity-total", "Total communiqué par le service : " + Number(result.total)));
          } else {
            section.append(element("p", "qxn-opportunity-total", "Indicateurs calculés sur les " + items.length + " enregistrement(s) retourné(s), sans extrapolation."));
          }
          if (!items.length) section.append(element("p", "qxn-empty", "Aucun résultat retourné par ce service."));
          for (const item of items) {
            const card = element("article", "qxn-directory-card qxn-opportunity-card");
            card.append(
              element("h4", "", item.title || item.name || source.noun + " sans titre"),
              element("span", "", [item.category, item.country || item.location, item.status].filter(Boolean).join(" · ") || source.title),
              element("p", "", formatNetworkDirectoryValue(item.summary || item.description))
            );
            if (item.id) {
              const open = element("button", "qxn-company-open", source.open);
              open.type = "button";
              open.dataset[source.key] = String(item.id);
              card.append(open);
            }
            section.append(card);
          }
          const go = element("button", "qxn-card-link", "Ouvrir l’espace complet →");
          go.type = "button";
          go.dataset.page = source.id;
          section.append(go);
        }
        sections.append(section);
      }
      summary.append(
        element("article", "qxn-opportunity-kpi", available + " / 3 espaces disponibles"),
        element("article", "qxn-opportunity-kpi", recordCount + " enregistrement(s) retourné(s)")
      );
      status.textContent = "Pilotage actualisé. Les indicateurs portent uniquement sur les résultats reçus des services métier.";
      submit.disabled = false;
    });
    form.requestSubmit?.();
  }

  function renderModulePage(id) {
    const details = PAGE_DETAILS[id];
    if (!details) return renderDashboard();
    const section = element("section", "qxn-section-intro");
    section.append(element("span", "qxn-eyebrow", "QUALEXA NETWORK · ESPACE MÉTIER"), element("h2", "", details[0]), element("p", "", details[1]));
    const notice = element("div", "qxn-development-notice");
    notice.append(element("b", "", "Développement progressif — version 2.4.1"), element("p", "", "Le périmètre fonctionnel est défini dans le cahier des charges NETWORK V2.0. Cet espace sera activé après mise en place de ses services métier, de la persistance des données et des contrôles d'accès CORE."));
    content.replaceChildren(section, notice);
  }

  /** Affiche les groupes ou événements à partir du service métier raccordé, sans contenu simulé. */
  async function renderCommunityDirectory(page, service, directory) {
    const isEvent = page === "events";
    const title = isEvent ? "Événements professionnels" : "Groupes & communautés";
    const noun = isEvent ? "événement" : "groupe";
    const heading = element("div", "qxn-section-intro");
    heading.append(
      element("span", "qxn-eyebrow", isEvent ? "QUALEXA NETWORK · EVENTS" : "QUALEXA NETWORK · COMMUNITIES"),
      element("h2", "", title),
      element("p", "", isEvent
        ? "Consulter les congrès, séminaires, webinaires et rencontres professionnelles."
        : "Découvrir les communautés professionnelles et leurs thématiques d'échange.")
    );
    const form = element("form", "qxn-directory-filters");
    const query = element("input", "qxn-search-input");
    query.type = "search";
    query.placeholder = isEvent ? "Nom, thème ou organisateur" : "Nom ou thématique du groupe";
    query.setAttribute("aria-label", isEvent ? "Rechercher un événement" : "Rechercher un groupe");
    const country = element("input", "qxn-search-input");
    country.placeholder = "Pays";
    country.setAttribute("aria-label", "Filtrer par pays");
    const submit = element("button", "qxn-search-submit", "Rechercher");
    submit.type = "submit";
    form.append(query, country, submit);
    const status = element("p", "qxn-search-status");
    status.setAttribute("role", "status");
    const results = element("div", "qxn-directory-results");
    results.setAttribute("aria-live", "polite");
    if (!service) {
      status.textContent = `Le service persistant des ${isEvent ? "événements" : "groupes"} n'est pas raccordé. Aucun contenu fictif n'est affiché.`;
      for (const control of [query, country, submit]) control.disabled = true;
    }
    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!service) return;
      submit.disabled = true;
      status.textContent = `Chargement des ${isEvent ? "événements" : "groupes"}…`;
      results.replaceChildren();
      try {
        const response = await directory.list(
          { query: query.value.trim(), country: country.value.trim() },
          { page: 1, pageSize: 20 }
        );
        const items = Array.isArray(response?.items) ? response.items : [];
        status.textContent = items.length ? `${items.length} ${noun}(s) retourné(s).` : `Aucun ${noun} ne correspond aux critères.`;
        for (const item of items) {
          const card = element("article", "qxn-directory-card");
          const name = item.name || item.title || (isEvent ? "Événement professionnel" : "Groupe professionnel");
          const metadata = isEvent
            ? [item.startDate || item.date, item.format || item.location, item.country].filter(Boolean)
            : [item.category || item.topic, item.country, item.visibility].filter(Boolean);
          card.append(
            element("h3", "", name),
            element("span", "", metadata.join(" · ") || (isEvent ? "Événement professionnel" : "Communauté professionnelle")),
            element("p", "", formatNetworkDirectoryValue(item.description || item.summary))
          );
          if (item.id) {
            const open = element("button", "qxn-company-open", isEvent ? "Consulter l'événement →" : "Consulter le groupe →");
            open.type = "button";
            open.dataset.networkResourceId = String(item.id);
            open.dataset.networkResourceType = page;
            card.append(open);
          }
          results.append(card);
        }
      } catch (error) {
        status.textContent = `Impossible de charger les ${isEvent ? "événements" : "groupes"}. Vérifie le service métier.`;
        console.error("[NETWORK] Lecture de l'annuaire communautaire impossible.", error);
      } finally {
        submit.disabled = false;
      }
    });
    content.replaceChildren(heading, form, status, results);
    if (service) form.requestSubmit?.();
  }

  /** Affiche une fiche de groupe ou d'événement en utilisant uniquement les données renvoyées par l'API. */
  async function renderCommunityProfile(page, resourceId) {
    const isEvent = page === "events";
    const directory = isEvent ? events : groups;
    const panel = element("section", "qxn-company-profile");
    const back = element("button", "qxn-company-back", isEvent ? "← Retour aux événements" : "← Retour aux groupes");
    back.type = "button";
    back.addEventListener("click", () => navigate(page));
    const status = element("p", "qxn-search-status", "Chargement de la fiche…");
    panel.append(back, status);
    content.replaceChildren(panel);
    try {
      const item = await directory.getById(resourceId);
      if (!item || typeof item !== "object") {
        status.textContent = "Aucune fiche n'a été retournée par le service métier.";
        return;
      }
      const title = element("h2", "", item.name || item.title || (isEvent ? "Événement professionnel" : "Groupe professionnel"));
      const subtitle = element("p", "qxn-company-subtitle", [
        item.category || item.topic || item.type,
        item.startDate || item.date,
        item.location,
        item.country
      ].filter(Boolean).join(" · "));
      const details = element("div", "qxn-company-profile-grid");
      const sections = isEvent
        ? [["Présentation", item.description || item.summary], ["Date et horaires", [item.startDate || item.date, item.endDate, item.time].filter(Boolean)], ["Lieu ou format", [item.location, item.format].filter(Boolean)], ["Organisateur", item.organizer], ["Programme", item.program], ["Modalités d'inscription", item.registrationDetails]]
        : [["Présentation", item.description || item.summary], ["Thématiques", item.topics || item.category], ["Règles et visibilité", [item.visibility, item.joinPolicy].filter(Boolean)], ["Responsable", item.organizer || item.owner], ["Ressources partagées", item.resources]];
      for (const [label, value] of sections) {
        const card = element("article", "qxn-company-detail-card");
        card.append(element("h3", "", label));
        card.append(element("p", "", formatNetworkDirectoryValue(value) || "Information non renseignée."));
        details.append(card);
      }
      // L'action dépend du statut renvoyé par le service et n'est activée que si l'API expose la méthode persistante.
      const participationState = getNetworkCommunityActionState(page, item);
      const actionName = participationState.actionName;
      const actionService = isEvent ? eventService : groupService;
      const actionAdapter = isEvent ? eventParticipation : groupParticipation;
      const action = element("button", "qxn-search-submit", participationState.label);
      action.type = "button";
      action.disabled = typeof actionService?.[actionName] !== "function";
      const actionStatus = element("p", "qxn-search-status");
      actionStatus.setAttribute("role", "status");
      if (action.disabled) {
        actionStatus.textContent = isEvent
          ? "Les inscriptions ne sont pas disponibles : le service d'événements ne propose pas encore cette opération."
          : "Les adhésions ne sont pas disponibles : le service des groupes ne propose pas encore cette opération.";
      }
      action.addEventListener("click", async () => {
        if (action.disabled) return;
        action.disabled = true;
        actionStatus.textContent = isEvent ? "Traitement de l'inscription…" : "Traitement de l'adhésion…";
        try {
          await actionAdapter[actionName](resourceId);
          actionStatus.textContent = "Le service métier a confirmé l'opération.";
          await renderCommunityProfile(page, resourceId);
        } catch (error) {
          actionStatus.textContent = "L'opération n'a pas été confirmée. Vérifie les conditions, les autorisations et le service.";
          console.error("[NETWORK] Action de participation impossible.", error);
          action.disabled = false;
        }
      });
      const participation = element("div", "qxn-mission-actions");
      participation.append(action, actionStatus);
      panel.replaceChildren(back, title, subtitle, details, participation);
      content.replaceChildren(panel);
    } catch (error) {
      status.textContent = "Impossible de charger cette fiche. Vérifie le service et les autorisations.";
      console.error("[NETWORK] Lecture de la fiche communautaire impossible.", error);
    }
  }

  /** Affiche la cartographie neuronale personnelle et gère dix profils maximum via le service métier. */
  async function renderRelationSpace() {
    const intro = element("div", "qxn-section-intro");
    intro.append(element("span", "qxn-eyebrow", "CARTOGRAPHIE PROFESSIONNELLE PERSONNELLE"), element("h2", "", "Mon espace de relations"), element("p", "", "Sélectionnez jusqu’à dix profils QUALEXA à retrouver dans votre cartographie. Cette sélection est privée et ne constitue ni un abonnement, ni une demande d’amitié, ni une relation réciproque."));
    const toolbar = element("div", "qxn-relation-toolbar");
    const counter = element("strong", "qxn-relation-counter", "— / 10 profils");
    // Le mode de démonstration reste isolé du service métier et n’écrit aucune donnée.
    const demoButton = element("button", "qxn-search-submit", "Visualiser 1 000 profils de test");
    demoButton.type = "button";
    const status = element("p", "qxn-relation-status", "Chargement de votre espace…");
    const map = element("div", "qxn-relation-map-frame");
    const management = element("section", "qxn-relation-management");
    const heading = element("h3", "", "Gérer mes profils sélectionnés");
    const form = element("form", "qxn-relation-search");
    const input = element("input", "qxn-search-input"); input.type = "search"; input.placeholder = "Rechercher un profil QUALEXA…"; input.setAttribute("aria-label", "Rechercher un profil professionnel"); input.minLength = 2;
    const submit = element("button", "qxn-search-submit", "Rechercher"); submit.type = "submit"; form.append(input, submit);
    const searchResults = element("div", "qxn-relation-search-results"); const selected = element("div", "qxn-relation-selected");
    toolbar.append(counter, demoButton); management.append(heading, form, searchResults, element("h3", "", "Profils dans mon espace"), selected); content.replaceChildren(intro, toolbar, status, map, management);
    // Bascule temporairement vers un graphe synthétique en mémoire, puis revient à la vue métier réelle.
    demoButton.addEventListener("click", () => {
      if (demoButton.dataset.active === "true") { relationSpaceDemoHandle?.destroy(); relationSpaceDemoHandle = null; renderRelationSpace(); return; }
      demoButton.dataset.active = "true";
      demoButton.textContent = "Retour à mon espace réel";
      management.hidden = true;
      counter.textContent = "1 000 profils de test";
      counter.dataset.demo = "true";
      status.textContent = "MODE DÉMONSTRATION — 1 000 profils fictifs et relations aléatoires. Données temporaires en mémoire, aucune écriture métier.";
      relationSpaceDemoHandle = renderRelationSpaceDemo(map);
      status.textContent = relationSpaceDemoHandle.nodeCount.toLocaleString("fr-FR") + " profils de test · " + relationSpaceDemoHandle.linkCount.toLocaleString("fr-FR") + " relations aléatoires · simulation non persistée.";
    });
    let profiles = [];
    const renderSelected = () => {
      counter.textContent = profiles.length + " / 10 profils"; selected.replaceChildren();
      if (!profiles.length) selected.append(element("p", "qxn-empty", "Votre espace est vide. Recherchez un profil professionnel pour commencer."));
      for (const profile of profiles) {
        const row = element("div", "qxn-relation-selected-item"); const identity = element("div", "qxn-relation-identity");
        identity.append(element("b", "", profile.name || profile.id), element("small", "", [profile.role, profile.organization].filter(Boolean).join(" · ")));
        const remove = element("button", "qxn-mark-read", "Retirer"); remove.type = "button";
        remove.addEventListener("click", async () => { remove.disabled = true; try { await relationSpace.remove(profile.id); profiles = await relationSpace.list(); renderSelected(); renderRelationSpaceMap(map, profiles, { name: displayName }, id => renderExpertProfile(id)); status.textContent = "Espace de relations actualisé."; } catch (error) { status.textContent = "Retrait impossible. Vérifiez le service et réessayez."; remove.disabled = false; } });
        row.append(identity, remove); selected.append(row);
      }
    };
    if (!relationSpaceService) { counter.textContent = "Service non raccordé"; status.textContent = "Le service persistant de l’espace de relations n’est pas encore raccordé. Vous pouvez lancer une simulation visuelle isolée."; map.replaceChildren(element("div", "qxn-empty", "Lancez la simulation pour examiner une cartographie de 1 000 profils fictifs.")); form.hidden = true; selected.append(element("p", "qxn-empty", "Gestion réelle indisponible tant que le service persistant n’est pas raccordé.")); return; }
    try { profiles = await relationSpace.list(); renderSelected(); renderRelationSpaceMap(map, profiles, { name: displayName }, id => renderExpertProfile(id)); status.textContent = "Votre cartographie personnelle est chargée."; }
    catch (error) { counter.textContent = "Espace indisponible"; status.textContent = "Impossible de charger votre espace. Vérifiez la disponibilité du service."; map.replaceChildren(element("div", "qxn-empty", "Aucune donnée n’a été chargée.")); console.error("[NETWORK] Lecture de l’espace de relations impossible.", error); return; }
    form.addEventListener("submit", async event => {
      event.preventDefault(); const query = input.value.trim(); if (query.length < 2) { status.textContent = "Saisissez au moins deux caractères."; return; }
      submit.disabled = true; status.textContent = "Recherche des profils QUALEXA…"; searchResults.replaceChildren();
      try {
        const response = await experts.list({ query }, { page: 1, pageSize: 20 }); const results = Array.isArray(response?.items) ? response.items : [];
        if (!results.length) searchResults.append(element("p", "qxn-empty", "Aucun profil correspondant."));
        for (const profile of results) {
          const id = String(profile.id ?? profile.profileId ?? "").trim(); if (!id || profiles.some(item => item.id === id)) continue;
          const row = element("div", "qxn-relation-selected-item"); const identity = element("div", "qxn-relation-identity");
          identity.append(element("b", "", profile.name || profile.fullName || "Profil professionnel"), element("small", "", [profile.role || profile.title || profile.specialty, profile.organizationName || profile.organization?.name].filter(Boolean).join(" · ")));
          const add = element("button", "qxn-search-submit", "Ajouter"); add.type = "button"; add.disabled = profiles.length >= 10;
          add.addEventListener("click", async () => { add.disabled = true; try { await relationSpace.add(id); profiles = await relationSpace.list(); renderSelected(); renderRelationSpaceMap(map, profiles, { name: displayName }, profileId => renderExpertProfile(profileId)); status.textContent = "Profil ajouté à votre espace personnel."; searchResults.replaceChildren(); input.value = ""; } catch (error) { status.textContent = error.message === "NETWORK_RELATION_SPACE_LIMIT_REACHED" ? "La limite de dix profils est atteinte. Retirez un profil avant d’en ajouter un autre." : "Ajout impossible. Vérifiez le service et réessayez."; add.disabled = false; } });
          row.append(identity, add); searchResults.append(row);
        }
        if (!searchResults.childElementCount) searchResults.append(element("p", "qxn-empty", "Aucun nouveau profil à ajouter dans ces résultats.")); status.textContent = results.length + " résultat(s) retourné(s).";
      } catch (error) { status.textContent = "La recherche de profils est indisponible."; } finally { submit.disabled = false; }
    });
  }

  /** Anime le changement d'espace sans retarder le chargement des données métier. */
  function animatePageTransition() {
    content.classList.remove("qxn-page-enter");
    // Force le recalcul pour rejouer l'animation lors de navigations successives.
    void content.offsetWidth;
    content.classList.add("qxn-page-enter");
  }

  /** Change d'espace, synchronise le titre et conserve un état de navigation accessible. */
  function navigate(page) {
    // Détruit la simulation temporaire dès que l’utilisateur quitte l’espace de relations.
    if (page !== "relation-space" && relationSpaceDemoHandle) { relationSpaceDemoHandle.destroy(); relationSpaceDemoHandle = null; }
    animatePageTransition();
    activePage = page;
    const title = page === "dashboard" ? "Tableau de bord" : page === "notifications" ? "Notifications" : (PAGE_DETAILS[page]?.[0] || "QUALEXA NETWORK");
    pageTitle.textContent = title;
    renderNavigation();
    if (page === "companies") renderCompaniesDirectory();
    else if (page === "opportunity-center") renderOpportunityCenter();
    else if (page === "marketplace") renderMarketplaceDirectory();
    else if (page === "missions") renderMissionsDirectory();
    else if (page === "jobs") renderJobsDirectory();
    else if (page === "experts") renderExpertsDirectory();
    else if (page === "suppliers") renderSuppliersDirectory();
    else if (page === "laboratories") renderLaboratoriesDirectory();
    else if (page === "groups") renderCommunityDirectory("groups", groupService, groups);
    else if (page === "events") renderCommunityDirectory("events", eventService, events);
    else if (page === "relation-space") renderRelationSpace();
    else if (page === "dashboard") renderDashboard();
    else if (page === "notifications") renderNotifications();
    else if (page === "search") renderSearch();
    else if (page === "preferences") renderPreferences();
    else renderModulePage(page);
  }

  // La navigation ne présente pas de boutons métier factices : seuls les écrans réellement disponibles s'ouvrent.
  nav.addEventListener("click", event => {
    const button = event.target.closest("[data-page]");
    if (button) navigate(button.dataset.page);
  });
  content.addEventListener("click", event => {
    const companyButton = event.target.closest("[data-company-id]");
    if (companyButton) {
      renderCompanyProfile(companyButton.dataset.companyId);
      return;
    }
    const expertButton = event.target.closest("[data-expert-id]");
    if (expertButton) {
      renderExpertProfile(expertButton.dataset.expertId);
      return;
    }
    const supplierButton = event.target.closest("[data-supplier-id]");
    if (supplierButton) {
      renderSupplierProfile(supplierButton.dataset.supplierId);
      return;
    }
    const marketplaceRequestButton = event.target.closest("[data-marketplace-request-id]");
    if (marketplaceRequestButton) { renderMarketplaceRequestProfile(marketplaceRequestButton.dataset.marketplaceRequestId); return; }
    const communityResourceButton = event.target.closest("[data-network-resource-id]");
    if (communityResourceButton) {
      renderCommunityProfile(communityResourceButton.dataset.networkResourceType, communityResourceButton.dataset.networkResourceId);
      return;
    }
    const jobButton = event.target.closest("[data-job-id]");
    if (jobButton) { renderJobProfile(jobButton.dataset.jobId); return; }
    const missionButton = event.target.closest("[data-mission-id]");
    if (missionButton) { renderMissionProfile(missionButton.dataset.missionId); return; }
    const laboratoryButton = event.target.closest("[data-laboratory-id]");
    if (laboratoryButton) {
      renderLaboratoryProfile(laboratoryButton.dataset.laboratoryId);
      return;
    }
    const markOne = event.target.closest("[data-mark-notification]");
    if (markOne) {
      try {
        core.markNotificationAsRead(markOne.dataset.markNotification);
        renderNotifications();
      } catch (error) {
        console.error("[NETWORK] Impossible de marquer la notification comme lue.", error);
      }
      return;
    }
    const markAll = event.target.closest("[data-mark-all-notifications]");
    if (markAll) {
      try {
        core.markAllNotificationsAsRead();
        renderNotifications();
      } catch (error) {
        console.error("[NETWORK] Impossible de marquer les notifications comme lues.", error);
      }
      return;
    }
    const button = event.target.closest("[data-page]");
    if (button) navigate(button.dataset.page);
  });
  notifButton.addEventListener("click", () => navigate("notifications"));
  shell.querySelector(".qxn-global-search").addEventListener("click", () => navigate("search"));
  shell.querySelector(".qxn-context-switch").addEventListener("click", openContextSwitcher);

  shell.querySelector(".qxn-connect").addEventListener("click", () => {
    // CONNECT est un service transversal : NETWORK ne crée pas de messagerie de substitution.
    const opened = core.openConnect();
    if (!opened) {
      content.replaceChildren();
      const notice = element("div", "qxn-development-notice");
      notice.append(element("b", "", "QUALEXA CONNECT"), element("p", "", "Le point d'intégration CONNECT n'est pas encore exposé dans cet environnement. Aucune messagerie locale de substitution n'est créée."));
      content.append(notice);
    }
  });


  renderNavigation();
  navigate("dashboard");
  return Object.freeze({
    version: NETWORK_VERSION,
    navigate,
    refreshNotifications: renderNotifications,
  });
}
