/**
 * Service de création d'événements d'audit extrait de js/01-core.js.
 * Stockage local uniquement : ce module ne rend pas l'audit inviolable.
 */
export function createAuditService({ getDatabase, getCurrentUser, getMode = () => "local", createId, nextReadableReference, save }) {
  return function recordAudit(action, table, id, summary, oldValue = null, newValue = null, reason = "") {
    const db = getDatabase(), user = getCurrentUser();
    const entry = table === "entries" ? db.entries.find(item => item.id === id) : null;
    const equipment = table === "equipment" ? db.equipment.find(item => item.id === id) : null;
    const account = table === "users" ? db.users.find(item => item.id === id) : null;
    const isAdmin = user?.role === "global_admin" || (getMode() === "local" && user?.id === "local-admin");
    const companyId = entry?.company_id || equipment?.company_id || account?.company_id ||
      (table === "settings" ? String(id).split("::")[0] : null) ||
      (table === "companies" ? id : null) || (!isAdmin ? user?.company_id : null);
    const department = entry?.department || equipment?.department || account?.department ||
      (table === "settings" ? String(id).split("::")[1] || null : null) || (!isAdmin ? user?.department : null);
    const timestamp = new Date().toISOString();
    db.audit_events.unshift({
      id: createId(),
      audit_ref: nextReadableReference("AT"),
      occurred_at: timestamp,
      timestamp,
      actor_id: user?.id,
      actor_name: user?.full_name || "Système",
      action,
      action_type: action,
      table_name: table,
      record_id: id,
      company_id: companyId,
      department,
      operation_id: entry?.operation_code || (table === "entries" ? id : null),
      summary,
      old_value: oldValue,
      new_value: newValue,
      reason
    });
    save();
  };
}
