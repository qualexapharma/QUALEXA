/**
 * Contrats des services métier transversaux consommés par QUALEXA NETWORK.
 *
 * Ces adaptateurs ne stockent aucune donnée localement et ne remplacent pas
 * les contrôles serveur. Les services doivent être fournis par CORE ou par
 * une API NETWORK authentifiée avant activation d'une fonctionnalité.
 */

function requireMethod(service, method, serviceName) {
  if (typeof service?.[method] !== "function") {
    throw new Error(`NETWORK_SERVICE_UNAVAILABLE:${serviceName}.${method}`);
  }
  return service[method].bind(service);
}

function normalizePagination(pagination = {}) {
  const page = Number(pagination.page ?? 1);
  const pageSize = Number(pagination.pageSize ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("NETWORK_INVALID_PAGINATION");
  }
  return { page, pageSize };
}

/** Recherche globale ; le filtrage d'autorisation doit être exécuté côté serveur. */
export function createNetworkSearchAdapter(searchService) {
  return Object.freeze({
    getSuggestions(query) {
      const value = String(query ?? "").trim();
      if (value.length < 2) return Promise.resolve([]);
      return requireMethod(searchService, "getSuggestions", "search")({ query: value });
    },
    search(query, filters = {}, pagination = {}) {
      const value = String(query ?? "").trim();
      if (!value) throw new Error("NETWORK_SEARCH_QUERY_REQUIRED");
      return requireMethod(searchService, "search", "search")({
        query: value,
        filters: structuredClone(filters),
        pagination: normalizePagination(pagination)
      });
    }
  });
}

/** Contexte professionnel : CORE demeure l'unique autorité sur les contextes accessibles. */
export function createNetworkContextAdapter(contextService) {
  return Object.freeze({
    getAvailableContexts() {
      return requireMethod(contextService, "getAvailableContexts", "CORE_CONTEXT")();
    },
    setActiveContext(contextId) {
      const id = String(contextId ?? "").trim();
      if (!id) throw new Error("NETWORK_CONTEXT_ID_REQUIRED");
      return requireMethod(contextService, "setActiveContext", "CORE_CONTEXT")({ contextId: id });
    }
  });
}

/** Préférences propres à NETWORK, persistées par le service applicatif authentifié. */
export function createNetworkPreferencesAdapter(preferencesService) {
  return Object.freeze({
    get() {
      return requireMethod(preferencesService, "get", "NETWORK_PREFERENCES")();
    },
    update(preferences) {
      if (!preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
        throw new Error("NETWORK_PREFERENCES_INVALID");
      }
      return requireMethod(preferencesService, "update", "NETWORK_PREFERENCES")({
        preferences: structuredClone(preferences)
      });
    }
  });
}


/** Contrat commun des annuaires NETWORK ; les droits et filtres sont appliqués côté serveur. */
export function createNetworkDirectoryAdapter(directoryService, directoryName = "directory") {
  return Object.freeze({
    list(filters = {}, pagination = {}) {
      if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
        throw new Error("NETWORK_DIRECTORY_FILTERS_INVALID");
      }
      return requireMethod(directoryService, "list", directoryName)({
        filters: structuredClone(filters),
        pagination: normalizePagination(pagination)
      });
    },
    getById(recordId) {
      const id = String(recordId ?? "").trim();
      if (!id) throw new Error("NETWORK_DIRECTORY_ID_REQUIRED");
      return requireMethod(directoryService, "getById", directoryName)({ id });
    }
  });
}


/**
 * Contrat des missions professionnelles NETWORK.
 * L'API doit appliquer l'autorisation CORE côté serveur et persister chaque opération.
 */
export function createNetworkMissionAdapter(missionService) {
  return Object.freeze({
    list(filters = {}, pagination = {}) {
      if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
        throw new Error("NETWORK_MISSION_FILTERS_INVALID");
      }
      return requireMethod(missionService, "list", "missions")({
        filters: structuredClone(filters),
        pagination: normalizePagination(pagination)
      });
    },
    getById(missionId) {
      const id = String(missionId ?? "").trim();
      if (!id) throw new Error("NETWORK_MISSION_ID_REQUIRED");
      return requireMethod(missionService, "getById", "missions")({ id });
    },
    create(mission) {
      if (!mission || typeof mission !== "object" || Array.isArray(mission)) {
        throw new Error("NETWORK_MISSION_INVALID");
      }
      const title = String(mission.title ?? "").trim();
      const description = String(mission.description ?? "").trim();
      if (!title || !description) throw new Error("NETWORK_MISSION_REQUIRED_FIELDS");
      return requireMethod(missionService, "create", "missions")({
        mission: { ...structuredClone(mission), title, description }
      });
    },
    apply(missionId, message = "") {
      const id = String(missionId ?? "").trim();
      if (!id) throw new Error("NETWORK_MISSION_ID_REQUIRED");
      return requireMethod(missionService, "apply", "missions")({
        missionId: id,
        message: String(message ?? "").trim()
      });
    }
  });
}


/**
 * Contrat commun des demandes de consultation et de devis.
 * Le service métier vérifie le rôle, l'organisation, les accès et la transition d'état côté serveur.
 */
export function createNetworkRequestAdapter(requestService, requestName = "requests") {
  return Object.freeze({
    list(filters = {}, pagination = {}) {
      if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
        throw new Error("NETWORK_REQUEST_FILTERS_INVALID");
      }
      return requireMethod(requestService, "list", requestName)({
        filters: structuredClone(filters),
        pagination: normalizePagination(pagination)
      });
    },
    getById(requestId) {
      const id = String(requestId ?? "").trim();
      if (!id) throw new Error("NETWORK_REQUEST_ID_REQUIRED");
      return requireMethod(requestService, "getById", requestName)({ id });
    },
    create(request) {
      if (!request || typeof request !== "object" || Array.isArray(request)) {
        throw new Error("NETWORK_REQUEST_INVALID");
      }
      const title = String(request.title ?? "").trim();
      const description = String(request.description ?? "").trim();
      if (!title || !description) throw new Error("NETWORK_REQUEST_REQUIRED_FIELDS");
      return requireMethod(requestService, "create", requestName)({
        request: { ...structuredClone(request), title, description }
      });
    },
    respond(requestId, response) {
      const id = String(requestId ?? "").trim();
      if (!id) throw new Error("NETWORK_REQUEST_ID_REQUIRED");
      if (!response || typeof response !== "object" || Array.isArray(response)) {
        throw new Error("NETWORK_REQUEST_RESPONSE_INVALID");
      }
      return requireMethod(requestService, "respond", requestName)({
        requestId: id,
        response: structuredClone(response)
      });
    }
  });
}


/**
 * Contrat du recrutement NETWORK.
 * Le serveur déduit le candidat et l'organisation depuis la session CORE,
 * vérifie les habilitations et contrôle l'état de l'offre avant toute écriture.
 */
export function createNetworkJobAdapter(jobService) {
  return Object.freeze({
    list(filters = {}, pagination = {}) {
      if (!filters || typeof filters !== "object" || Array.isArray(filters)) {
        throw new Error("NETWORK_JOB_FILTERS_INVALID");
      }
      return requireMethod(jobService, "list", "jobs")({
        filters: structuredClone(filters),
        pagination: normalizePagination(pagination)
      });
    },
    getById(jobId) {
      const id = String(jobId ?? "").trim();
      if (!id) throw new Error("NETWORK_JOB_ID_REQUIRED");
      return requireMethod(jobService, "getById", "jobs")({ id });
    },
    create(job) {
      if (!job || typeof job !== "object" || Array.isArray(job)) {
        throw new Error("NETWORK_JOB_INVALID");
      }
      const title = String(job.title ?? "").trim();
      const description = String(job.description ?? "").trim();
      if (!title || !description) throw new Error("NETWORK_JOB_REQUIRED_FIELDS");
      return requireMethod(jobService, "create", "jobs")({
        job: { ...structuredClone(job), title, description }
      });
    },
    apply(jobId, application) {
      const id = String(jobId ?? "").trim();
      if (!id) throw new Error("NETWORK_JOB_ID_REQUIRED");
      if (!application || typeof application !== "object" || Array.isArray(application)) {
        throw new Error("NETWORK_JOB_APPLICATION_INVALID");
      }
      const message = String(application.message ?? "").trim();
      const cvDocumentReference = application.cvDocumentReference == null
        ? null : String(application.cvDocumentReference).trim() || null;
      return requireMethod(jobService, "apply", "jobs")({
        jobId: id,
        application: { message, cvDocumentReference }
      });
    }
  });
}
