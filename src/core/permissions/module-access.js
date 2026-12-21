/** Contrôle d'accès aux modules QUALEXA depuis les habilitations CORE. */
const MODULES = Object.freeze(["elogbook", "devi", "qa-academy", "network"]);
export function hasModuleAccess(user, moduleId) {
  if (!user || user.active === false || !MODULES.includes(moduleId)) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [user.role].filter(Boolean);
  // Conserve le privilège administrateur historique même si roles est également renseigné.
  if (user.role === "global_admin" || roles.includes("global_admin") || user.id === "local-admin") return true;
  const permission = moduleId + ":access";
  const assigned = user.module_permissions;
  // Compatibilité historique : E-Logbook reste accessible aux anciens comptes.
  // DEVI, ACADEMOE et NETWORK nécessitent une habilitation explicite de l'administrateur.
  if (!Array.isArray(assigned)) return moduleId === "elogbook";
  return assigned.includes(permission) || assigned.includes(moduleId);
}
