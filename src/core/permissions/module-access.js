/** Contrôle d'accès aux modules QUALEXA depuis les habilitations CORE. */
const MODULES = Object.freeze(["elogbook", "devi"]);
export function hasModuleAccess(user, moduleId) {
  if (!user || user.active === false || !MODULES.includes(moduleId)) return false;
  if (user.role === "global_admin" || user.id === "local-admin") return true;
  const permission = moduleId + ":access";
  const assigned = user.module_permissions;
  // Compatibilité : les comptes historiques conservant le modèle E-Logbook
  // gardent leur accès E-Logbook. DEVI exige une attribution explicite.
  if (!Array.isArray(assigned)) return moduleId === "elogbook";
  return assigned.includes(permission) || assigned.includes(moduleId);
}
