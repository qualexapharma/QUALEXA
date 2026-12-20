/** Vérification déterministe des permissions applicatives internes. */
export function hasPermission(subject, permission, context = {}) {
  if (!subject || subject.active === false || typeof permission !== "string" || !permission.trim()) return false;
  const permissions = Array.isArray(subject.permissions) ? subject.permissions : [];
  if (permissions.includes("*") || permissions.includes(permission)) return true;
  const scoped = subject.scopedPermissions;
  if (!scoped || typeof scoped !== "object") return false;
  const scopeKey = context.companyId ? `company:${context.companyId}` : "global";
  const values = scoped[scopeKey];
  return Array.isArray(values) && (values.includes("*") || values.includes(permission));
}
