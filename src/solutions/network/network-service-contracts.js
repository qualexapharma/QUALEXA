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
 * Actions de participation aux groupes et événements ; chaque décision d'accès
 * et chaque transition d'inscription restent contrôlées et persistées côté serveur.
 */
export function createNetworkCommunityAdapter(service, resourceName = "groups") {
  const invoke = (method, id) => {
    const resourceId = String(id ?? "").trim();
    if (!resourceId) throw new Error("NETWORK_COMMUNITY_ID_REQUIRED");
    return requireMethod(service, method, resourceName)({ id: resourceId });
  };
  return Object.freeze({
    join(groupId) {
      if (resourceName !== "groups") throw new Error("NETWORK_COMMUNITY_ACTION_INVALID");
      return invoke("join", groupId);
    },
    leave(groupId) {
      if (resourceName !== "groups") throw new Error("NETWORK_COMMUNITY_ACTION_INVALID");
      return invoke("leave", groupId);
    },
    register(eventId) {
      if (resourceName !== "events") throw new Error("NETWORK_COMMUNITY_ACTION_INVALID");
      return invoke("register", eventId);
    },
    unregister(eventId) {
      if (resourceName !== "events") throw new Error("NETWORK_COMMUNITY_ACTION_INVALID");
      return invoke("unregister", eventId);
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


/** Profil utilisateur : CORE demeure propriétaire de l'identité et des coordonnées. */
export function createNetworkProfileAdapter(service) {
  const keys = ["firstName", "lastName", "phone", "linkedinUrl"];
  return Object.freeze({
    get() { return requireMethod(service, "get", "CORE_PROFILE")(); },
    update(value = {}) {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("NETWORK_PROFILE_INVALID");
      const profile = Object.fromEntries(keys.map(key => [key, String(value[key] ?? "").trim()]));
      if (!profile.firstName || !profile.lastName) throw new Error("NETWORK_PROFILE_NAME_REQUIRED");
      if (profile.firstName.length > 100 || profile.lastName.length > 100 || profile.phone.length > 40) throw new Error("NETWORK_PROFILE_FIELD_TOO_LONG");
      if (profile.linkedinUrl && !/^https:\/\/(www\.)?linkedin\.com\//i.test(profile.linkedinUrl)) throw new Error("NETWORK_PROFILE_LINKEDIN_INVALID");
      return requireMethod(service, "update", "CORE_PROFILE")({ profile });
    },
    uploadAvatar(file) {
      if (!file || typeof file !== "object") throw new Error("NETWORK_PROFILE_AVATAR_REQUIRED");
      if (!/^image\/(png|jpeg|webp)$/.test(String(file.type || ""))) throw new Error("NETWORK_PROFILE_AVATAR_TYPE_INVALID");
      if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 2097152) throw new Error("NETWORK_PROFILE_AVATAR_SIZE_INVALID");
      return requireMethod(service, "uploadAvatar", "CORE_PROFILE")({ file });
    }
  });
}

/** Messagerie privée CORE ; l'expéditeur et les droits sont déduits de la session serveur. */
export function createNetworkMessagingAdapter(service) {
  return Object.freeze({
    listInbox(pagination = {}) { return requireMethod(service, "listInbox", "CORE_MESSAGING")({ pagination: normalizePagination(pagination) }); },
    listSent(pagination = {}) { return requireMethod(service, "listSent", "CORE_MESSAGING")({ pagination: normalizePagination(pagination) }); },
    send(value = {}) {
      if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("NETWORK_MESSAGE_INVALID");
      const recipientEmail = String(value.recipientEmail ?? "").trim().toLowerCase();
      const subject = String(value.subject ?? "").trim(), body = String(value.body ?? "").trim();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipientEmail)) throw new Error("NETWORK_MESSAGE_RECIPIENT_INVALID");
      if (!subject || !body) throw new Error("NETWORK_MESSAGE_REQUIRED_FIELDS");
      if (subject.length > 180 || body.length > 10000) throw new Error("NETWORK_MESSAGE_TOO_LONG");
      return requireMethod(service, "send", "CORE_MESSAGING")({ message: { recipientEmail, subject, body } });
    },
    markRead(messageId) {
      const id = String(messageId ?? "").trim();
      if (!id) throw new Error("NETWORK_MESSAGE_ID_REQUIRED");
      return requireMethod(service, "markRead", "CORE_MESSAGING")({ messageId: id });
    }
  });
}
