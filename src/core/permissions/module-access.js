/** Contrôle d'accès aux modules QUALEXA depuis les habilitations CORE. */
const MODULES = Object.freeze(["elogbook", "devi", "qa-academy", "network"]);
export function hasModuleAccess(user, moduleId) {
  if (!user || user.active === false || !MODULES.includes(moduleId)) return false;
  const roles = Array.isArray(user.roles) ? user.roles : [user.role].filter(Boolean);
  // Conserve le privilège administrateur historique même si roles est également renseigné.
  if (user.role === "global_admin" || roles.includes("global_admin") || user.id === "local-admin") return true;
  // Q-LOGBOOK conserve l’authentification historique : l’accès au module ne doit pas être bloqué par une liste CORE incomplète. Le runtime Q-LOGBOOK applique ensuite ses propres contrôles de session et de rôle.\n  if (moduleId === "elogbook") return true;\n  const permission = moduleId + ":access";
  const assigned = user.module_permissions;
  // Compatibilité historique : Q-Logbook reste accessible aux anciens comptes.
  // DEVI, ACADEMOE et NETWORK nécessitent une habilitation explicite de l'administrateur.
  if (!Array.isArray(assigned)) return moduleId === "elogbook";
  return assigned.includes(permission) || assigned.includes(moduleId);
}
