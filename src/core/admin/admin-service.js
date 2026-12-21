/**
 * QUALEXA CORE — administration centrale des comptes et organisations.
 * V1.0.0 — contrat métier sécurisé, sans persistance navigateur.
 *
 * Le repository est exclusivement injecté par l'infrastructure serveur.
 * Chaque opération doit revérifier la session, le rôle global_admin,
 * le périmètre organisationnel et les règles d'audit côté serveur.
 */
const clean = value => String(value ?? "").trim();
const EMAIL = /^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/;
const USERNAME = /^[a-zA-Z0-9._-]{3,80}$/;
const MODULES = new Set(["elogbook", "devi", "capa", "riski", "clean", "qa-academy", "network"]);
const ROLES = new Set([
  "collaborator", "structure_verifier", "structure_moderator",
  "quality_assurance", "devi_investigator", "devi_lead_investigator"
]);
const METHODS = Object.freeze([
  "listAccounts", "createAccount", "updateAccount", "setAccountStatus",
  "listOrganizations", "createOrganization", "updateOrganization",
  "listStructures", "createStructure", "setStructureStatus",
  "listRoles", "assignModuleAccess", "getAccountAudit"
]);

function requireGlobalAdministrator(getContext) {
  const context = getContext?.();
  const user = context?.user;
  const roles = Array.isArray(user?.roles) ? user.roles : [user?.role].filter(Boolean);
  if (!user?.id || !roles.includes("global_admin")) {
    throw new Error("CORE_GLOBAL_ADMIN_REQUIRED");
  }
  return Object.freeze({ id: String(user.id) });
}

function requireInputObject(input, code) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error(code);
  return input;
}

function normalizeAccountInput(input, { creating = false } = {}) {
  requireInputObject(input, "CORE_ADMIN_ACCOUNT_INVALID");
  const value = {
    firstName: clean(input.firstName),
    lastName: clean(input.lastName),
    username: clean(input.username),
    email: clean(input.email).toLowerCase(),
    companyId: clean(input.companyId),
    structureId: clean(input.structureId),
    roles: [...new Set((Array.isArray(input.roles) ? input.roles : []).map(clean).filter(Boolean))],
    moduleAccess: [...new Set((Array.isArray(input.moduleAccess) ? input.moduleAccess : []).map(clean).filter(Boolean))]
  };
  if (!value.firstName || value.firstName.length > 80 ||
      !value.lastName || value.lastName.length > 80 ||
      !USERNAME.test(value.username) || !EMAIL.test(value.email) ||
      !value.companyId || !value.structureId || !value.roles.length) {
    throw new Error("CORE_ADMIN_ACCOUNT_FIELDS_INVALID");
  }
  if (value.roles.some(role => !ROLES.has(role))) throw new Error("CORE_ADMIN_ROLE_INVALID");
  if (value.moduleAccess.some(module => !MODULES.has(module))) throw new Error("CORE_ADMIN_MODULE_INVALID");
  if (creating && input.id) throw new Error("CORE_ADMIN_ID_MUST_BE_SERVER_GENERATED");
  return value;
}

function normalizeOrganization(input) {
  requireInputObject(input, "CORE_ADMIN_ORGANIZATION_INVALID");
  const name = clean(input.name);
  if (!name || name.length > 160) throw new Error("CORE_ADMIN_ORGANIZATION_NAME_INVALID");
  return { name, legalName: clean(input.legalName).slice(0, 200), country: clean(input.country).slice(0, 100) };
}

function normalizeStructure(input) {
  requireInputObject(input, "CORE_ADMIN_STRUCTURE_INVALID");
  const name = clean(input.name);
  const companyId = clean(input.companyId);
  if (!name || name.length > 120 || !companyId) throw new Error("CORE_ADMIN_STRUCTURE_FIELDS_INVALID");
  return { name, companyId };
}

function normalizePagination(input = {}) {
  const page = Number(input.page ?? 1);
  const pageSize = Number(input.pageSize ?? 25);
  if (!Number.isInteger(page) || page < 1 || !Number.isInteger(pageSize) || pageSize < 1 || pageSize > 100) {
    throw new Error("CORE_ADMIN_PAGINATION_INVALID");
  }
  return { page, pageSize };
}

export function createCoreAdminServices({ repository, getContext = () => null } = {}) {
  if (!repository || typeof repository !== "object") throw new TypeError("CORE_ADMIN_REPOSITORY_REQUIRED");
  const missing = METHODS.filter(method => typeof repository[method] !== "function");
  if (missing.length) throw new TypeError("CORE_ADMIN_REPOSITORY_INCOMPLETE:" + missing.join(","));

  const actor = () => requireGlobalAdministrator(getContext);
  const call = (method, args) => repository[method](args);

  async function listAccounts(filters = {}, pagination = {}) {
    const admin = actor();
    const safeFilters = {
      query: clean(filters.query).slice(0, 120),
      companyId: clean(filters.companyId),
      status: ["active", "suspended", "disabled", "all"].includes(filters.status) ? filters.status : "all"
    };
    return call("listAccounts", { actorId: admin.id, filters: safeFilters, pagination: normalizePagination(pagination) });
  }

  async function createAccount(input) {
    const admin = actor();
    const account = normalizeAccountInput(input, { creating: true });
    // Le serveur crée une invitation/activation contrôlée ; aucun mot de passe en clair
    // n'est fourni par le formulaire d'administration.
    return call("createAccount", { actorId: admin.id, account });
  }

  async function updateAccount(accountId, input) {
    const admin = actor();
    const id = clean(accountId);
    if (!id || id === admin.id) throw new Error("CORE_ADMIN_ACCOUNT_TARGET_INVALID");
    return call("updateAccount", { actorId: admin.id, accountId: id, account: normalizeAccountInput(input) });
  }

  async function setAccountStatus(accountId, status, reason) {
    const admin = actor();
    const id = clean(accountId);
    if (!id || id === admin.id) throw new Error("CORE_ADMIN_SELF_STATUS_CHANGE_FORBIDDEN");
    if (!["active", "suspended", "disabled"].includes(status)) throw new Error("CORE_ADMIN_ACCOUNT_STATUS_INVALID");
    const justification = clean(reason);
    if (justification.length < 5 || justification.length > 1000) throw new Error("CORE_ADMIN_STATUS_REASON_REQUIRED");
    return call("setAccountStatus", { actorId: admin.id, accountId: id, status, reason: justification });
  }

  async function listOrganizations(pagination = {}) {
    const admin = actor();
    return call("listOrganizations", { actorId: admin.id, pagination: normalizePagination(pagination) });
  }

  async function createOrganization(input) {
    const admin = actor();
    return call("createOrganization", { actorId: admin.id, organization: normalizeOrganization(input) });
  }

  async function updateOrganization(organizationId, input) {
    const admin = actor();
    const id = clean(organizationId);
    if (!id) throw new Error("CORE_ADMIN_ORGANIZATION_ID_REQUIRED");
    return call("updateOrganization", { actorId: admin.id, organizationId: id, organization: normalizeOrganization(input) });
  }

  async function listStructures(companyId, pagination = {}) {
    const admin = actor();
    const id = clean(companyId);
    if (!id) throw new Error("CORE_ADMIN_COMPANY_ID_REQUIRED");
    return call("listStructures", { actorId: admin.id, companyId: id, pagination: normalizePagination(pagination) });
  }

  async function createStructure(input) {
    const admin = actor();
    return call("createStructure", { actorId: admin.id, structure: normalizeStructure(input) });
  }

  async function setStructureStatus(structureId, active, reason) {
    const admin = actor();
    const id = clean(structureId);
    const justification = clean(reason);
    if (!id || typeof active !== "boolean" || justification.length < 5 || justification.length > 1000) {
      throw new Error("CORE_ADMIN_STRUCTURE_STATUS_INVALID");
    }
    return call("setStructureStatus", { actorId: admin.id, structureId: id, active, reason: justification });
  }

  async function listRoles() {
    const admin = actor();
    return call("listRoles", { actorId: admin.id });
  }

  async function assignModuleAccess(accountId, modules, reason) {
    const admin = actor();
    const id = clean(accountId);
    const values = [...new Set((Array.isArray(modules) ? modules : []).map(clean).filter(Boolean))];
    const justification = clean(reason);
    if (!id || id === admin.id || values.some(module => !MODULES.has(module)) ||
        justification.length < 5 || justification.length > 1000) {
      throw new Error("CORE_ADMIN_MODULE_ACCESS_INVALID");
    }
    return call("assignModuleAccess", { actorId: admin.id, accountId: id, modules: values, reason: justification });
  }

  async function getAccountAudit(accountId, pagination = {}) {
    const admin = actor();
    const id = clean(accountId);
    if (!id) throw new Error("CORE_ADMIN_ACCOUNT_ID_REQUIRED");
    return call("getAccountAudit", { actorId: admin.id, accountId: id, pagination: normalizePagination(pagination) });
  }

  return Object.freeze({
    accounts: Object.freeze({ list: listAccounts, create: createAccount, update: updateAccount, setStatus: setAccountStatus, audit: getAccountAudit }),
    organizations: Object.freeze({ list: listOrganizations, create: createOrganization, update: updateOrganization }),
    structures: Object.freeze({ list: listStructures, create: createStructure, setStatus: setStructureStatus }),
    roles: Object.freeze({ list: listRoles }),
    access: Object.freeze({ assignModules: assignModuleAccess })
  });
}
