/**
 * Service de création d'événements d'audit extrait de js/01-core.js.
 * Le contrôleur conserve le chaînage cryptographique, l'interface et les alertes.
 * Le stockage local reste modifiable : ce service ne rend pas l'audit inviolable.
 */
export function createAuditService({
  getDatabase, getCurrentUser, getMode = () => "local",
  createId, nextReadableReference, save,
  snapshotForAudit = value => value
}) {
  if (typeof getDatabase !== "function" || typeof getCurrentUser !== "function" ||
      typeof createId !== "function" || typeof nextReadableReference !== "function" ||
      typeof save !== "function") {
    throw new TypeError("AUDIT_SERVICE_DEPENDENCIES_REQUIRED");
  }
  return function recordAudit(action, table, id, summary, oldValue = null, newValue = null, reason = "", actor = null) {
    const db = getDatabase(), user = getCurrentUser();
    if (!db || typeof db !== "object") throw new TypeError("DATABASE_REQUIRED");
    db.entries = Array.isArray(db.entries) ? db.entries : [];
    db.equipment = Array.isArray(db.equipment) ? db.equipment : [];
    db.users = Array.isArray(db.users) ? db.users : [];
    db.audit_events = Array.isArray(db.audit_events) ? db.audit_events : [];
    const entry = table === "entries" ? db.entries.find(item => item.id === id) : null;
    const equipment = table === "equipment" ? db.equipment.find(item => item.id === id) : null;
    const account = table === "users" ? db.users.find(item => item.id === id) : null;
    const isAdmin = user?.role === "global_admin" || (getMode() === "local" && user?.id === "local-admin");
    const companyId = entry?.company_id || equipment?.company_id || account?.company_id ||
      (table === "settings" ? String(id).split("::")[0] : null) ||
      (table === "companies" ? id : null) || (!isAdmin ? user?.company_id : null);
    const department = entry?.department || equipment?.department || account?.department ||
      (table === "settings" ? String(id).split("::")[1] || null : null) || (!isAdmin ? user?.department : null);
    const actorUser = actor || user;
    db.audit_events.unshift({
      id: createId(),
      audit_ref: nextReadableReference("AT"),
      occurred_at: new Date().toISOString(),
      timestamp: new Date().toISOString(),
      actor_id: actorUser?.id || null,
      actor_name: actorUser?.full_name || "Système",
      action,
      action_type: action,
      table_name: table,
      record_id: id,
      company_id: companyId,
      department,
      operation_id: entry?.operation_code || (table === "entries" ? id : null),
      summary,
      old_value: snapshotForAudit(oldValue),
      new_value: snapshotForAudit(newValue),
      reason
    });
    return save();
  };
}
