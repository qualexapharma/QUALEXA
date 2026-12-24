/** Contrôle d'accès aux solutions QUALEXA depuis les habilitations CORE. */
export const QUALEXA_MODULES = Object.freeze([
  "elogbook", "devi", "capa", "riski", "clean", "qa-academy", "network", "inspect"
]);

const MODULE_ALIASES = Object.freeze({
  elogbook: ["elogbook:access", "elogbook"],
  devi: ["devi:access", "devi"],
  capa: ["capa:access", "capa"],
  riski: ["riski:access", "riski"],
  clean: ["clean:access", "clean"],
  "qa-academy": ["qa-academy:access", "qa-academy"],
  network: ["network:access", "network"],
  inspect: ["inspect:access", "inspect"]
});

export function hasModuleAccess(user, moduleId) {
  if (!user || user.active === false || !QUALEXA_MODULES.includes(moduleId)) return false;

  const roles = Array.isArray(user.roles) ? user.roles : [user.role].filter(Boolean);
  if (user.role === "global_admin" || roles.includes("global_admin") || user.id === "local-admin") return true;

  // Compatibilité du Q-LOGBOOK historique : il conserve sa session propre.
  if (moduleId === "elogbook") return true;

  // Le repository PostgreSQL expose moduleAccess ; l'ancien runtime utilise module_permissions.
  const assigned = [
    ...(Array.isArray(user.moduleAccess) ? user.moduleAccess : []),
    ...(Array.isArray(user.module_access) ? user.module_access : []),
    ...(Array.isArray(user.module_permissions) ? user.module_permissions : [])
  ];
  const allowed = new Set(MODULE_ALIASES[moduleId]);
  return assigned.some(permission => allowed.has(String(permission)));
}
