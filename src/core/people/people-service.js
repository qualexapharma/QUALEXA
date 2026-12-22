/**
 * QUALEXA CORE — profils, avatars, messagerie privée et notifications.
 * V1.2.0 — contrôle complet du contrat repository au démarrage.
 *
 * IMPORTANT :
 * - Aucun localStorage ni stockage navigateur n'est utilisé ici.
 * - Le repository doit être une implémentation serveur authentifiée.
 * - Chaque méthode serveur doit revérifier l'identité, les droits et le périmètre.
 * - sendMessage doit enregistrer le message ET sa notification dans une transaction.
 * - Les avatars doivent être stockés en privé et servis via URL signée/contrôlée.
 */
const clean = value => String(value ?? "").trim();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AVATAR_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const PROFILE_FIELDS = ["phone", "linkedinUrl", "headline", "bio", "language", "timeZone", "visibility"];
const VISIBILITY = new Set(["private", "company", "network"]);
const LANGUAGES = new Set(["fr", "en", "ar"]);
const REQUIRED_REPOSITORY_METHODS = Object.freeze([
  "getProfile", "updateProfile", "uploadAvatar", "listMessages",
  "sendMessage", "markMessageRead", "listNotifications", "markNotificationRead"
]);

function requireRepositoryMethod(repository, method) {
  if (typeof repository?.[method] !== "function") {
    throw new Error(`CORE_REPOSITORY_METHOD_UNAVAILABLE:${method}`);
  }
  return repository[method].bind(repository);
}

function normalizePagination(value = {}) {
  const page = Number(value.page ?? 1);
  const pageSize = Number(value.pageSize ?? 20);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("CORE_INVALID_PAGINATION");
  }
  return { page, pageSize };
}

async function requireActor(getContext) {
  const context = await getContext?.();
  const user = context?.user;
  if (!user?.id) throw new Error("CORE_AUTHENTICATED_USER_REQUIRED");
  return Object.freeze({
    id: String(user.id),
    // Contexte organisationnel issu de CORE ; le serveur doit le revalider
    // et ne jamais considérer cette valeur cliente comme une preuve d'autorisation.
    companyId: clean(context.company?.id || user.company_id) || null
  });
}

function normalizeProfile(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("CORE_PROFILE_INVALID");
  // L'identité officielle et les droits sont administrés par CORE, pas par ce formulaire.
  const profile = Object.fromEntries(PROFILE_FIELDS.map(key => [key, clean(input[key])]));
  profile.visibility = clean(input.visibility || "company");
  profile.language = clean(input.language || "fr");
  profile.timeZone = clean(input.timeZone || "Africa/Algiers");
  if (!VISIBILITY.has(profile.visibility)) throw new Error("CORE_PROFILE_VISIBILITY_INVALID");
  if (!LANGUAGES.has(profile.language)) throw new Error("CORE_PROFILE_LANGUAGE_INVALID");
  if (profile.phone.length > 40 || profile.linkedinUrl.length > 300 ||
      profile.headline.length > 160 || profile.bio.length > 2000 || profile.timeZone.length > 80) {
    throw new Error("CORE_PROFILE_FIELD_TOO_LONG");
  }
  if (profile.linkedinUrl && !/^https:\/\/(www\.)?linkedin\.com\//i.test(profile.linkedinUrl)) {
    throw new Error("CORE_PROFILE_LINKEDIN_INVALID");
  }
  return profile;
}

/**
 * Construit les services CORE à partir d'un repository serveur.
 * Le repository n'est pas fourni par le navigateur : il est injecté par
 * l'adaptateur d'infrastructure de confiance de l'application.
 */
export function createCorePeopleServices({ repository, getContext = () => null } = {}) {
  if (!repository || typeof repository !== "object") throw new TypeError("CORE_PEOPLE_REPOSITORY_REQUIRED");
  // Refuser l'activation partielle : un écran ne doit pas sembler disponible
  // alors que certaines opérations de sécurité/persistance manquent.
  const missingMethods = REQUIRED_REPOSITORY_METHODS.filter(method => typeof repository[method] !== "function");
  if (missingMethods.length) {
    throw new TypeError(`CORE_PEOPLE_REPOSITORY_INCOMPLETE:${missingMethods.join(",")}`);
  }

  async function getProfile() {
    const actor = await requireActor(getContext);
    return requireRepositoryMethod(repository, "getProfile")({ userId: actor.id, companyId: actor.companyId });
  }

  async function updateProfile(input) {
    const actor = await requireActor(getContext);
    const profile = normalizeProfile(input);
    return requireRepositoryMethod(repository, "updateProfile")({ userId: actor.id, companyId: actor.companyId, profile });
  }

  async function uploadAvatar(file) {
    const actor = await requireActor(getContext);
    if (!file || typeof file !== "object" || !AVATAR_TYPES.has(clean(file.type))) {
      throw new Error("CORE_AVATAR_TYPE_INVALID");
    }
    if (!Number.isFinite(file.size) || file.size <= 0 || file.size > 2 * 1024 * 1024) {
      throw new Error("CORE_AVATAR_SIZE_INVALID");
    }
    // Le repository doit analyser le contenu réel, réencoder l'image et la stocker en privé.
    return requireRepositoryMethod(repository, "uploadAvatar")({ userId: actor.id, companyId: actor.companyId, file });
  }

  async function listInbox(pagination = {}) {
    const actor = await requireActor(getContext);
    return requireRepositoryMethod(repository, "listMessages")({
      userId: actor.id, companyId: actor.companyId, folder: "inbox", pagination: normalizePagination(pagination)
    });
  }

  async function listSent(pagination = {}) {
    const actor = await requireActor(getContext);
    return requireRepositoryMethod(repository, "listMessages")({
      userId: actor.id, companyId: actor.companyId, folder: "sent", pagination: normalizePagination(pagination)
    });
  }

  async function sendMessage(input = {}) {
    const actor = await requireActor(getContext);
    if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("CORE_MESSAGE_INVALID");
    const recipientEmail = clean(input.recipientEmail).toLowerCase();
    const subject = clean(input.subject);
    const body = clean(input.body);
    if (!EMAIL.test(recipientEmail)) throw new Error("CORE_MESSAGE_RECIPIENT_INVALID");
    if (!subject || !body) throw new Error("CORE_MESSAGE_REQUIRED_FIELDS");
    if (subject.length > 180 || body.length > 10000) throw new Error("CORE_MESSAGE_TOO_LONG");
    // L'expéditeur est toujours tiré du contexte CORE, jamais du formulaire.
    // Le repository résout le destinataire, vérifie les règles de confidentialité,
    // persiste le message et crée la notification de réception atomiquement.
    return requireRepositoryMethod(repository, "sendMessage")({
      senderId: actor.id, senderCompanyId: actor.companyId, recipientEmail, subject, body
    });
  }

  async function markMessageRead(messageId) {
    const actor = await requireActor(getContext);
    const id = clean(messageId);
    if (!id) throw new Error("CORE_MESSAGE_ID_REQUIRED");
    return requireRepositoryMethod(repository, "markMessageRead")({ userId: actor.id, companyId: actor.companyId, messageId: id });
  }

  async function listNotifications(pagination = {}) {
    const actor = await requireActor(getContext);
    return requireRepositoryMethod(repository, "listNotifications")({
      userId: actor.id, companyId: actor.companyId, pagination: normalizePagination(pagination)
    });
  }

  async function markNotificationRead(notificationId) {
    const actor = await requireActor(getContext);
    const id = clean(notificationId);
    if (!id) throw new Error("CORE_NOTIFICATION_ID_REQUIRED");
    return requireRepositoryMethod(repository, "markNotificationRead")({ userId: actor.id, companyId: actor.companyId, notificationId: id });
  }

  return Object.freeze({
    profile: Object.freeze({ get: getProfile, update: updateProfile, uploadAvatar }),
    messaging: Object.freeze({ listInbox, listSent, send: sendMessage, markRead: markMessageRead }),
    notifications: Object.freeze({ list: listNotifications, markRead: markNotificationRead })
  });
}
