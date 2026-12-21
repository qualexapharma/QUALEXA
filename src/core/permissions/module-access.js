/** Contrôle d'accès aux modules QUALEXA depuis les habilitations CORE. */
const MODULES = Object.freeze(["elogbook", "devi", "qa-academy", "network"]);

export function hasModuleAccess(user, moduleId) {
  if (!user || user.active === false || !MODULES.includes(moduleId)) return false;

  const roles = Array.isArray(user.roles) ? user.roles : [user.role].filter(Boolean);

  // Conserve le privilège administrateur historique même si roles est également renseigné.
  if (user.role === "global_admin" || roles.includes("global_admin") || user.id === "local-admin") return true;

  // Q-LOGBOOK conserve son authentification historique : CORE ne doit pas le bloquer
  // à cause d'une liste d'habilitations incomplète. Le module vérifie ensuite sa session.
  if (moduleId === "elogbook") return true;

  // Les autres modules nécessitent une habilitation CORE explicite.
  const permission = moduleId + ":access";
  const assigned = user.module_permissions;
  if (!Array.isArray(assigned)) return false;

  return assigned.includes(permission) || assigned.includes(moduleId);
}
