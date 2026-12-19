/**
 * Service de références extrait de js/01-core.js.
 * Module parallèle : non raccordé à l'application historique à ce stade.
 */
const monthKey = value => {
  const date = new Date(value);
  return `${String(date.getFullYear()).slice(-2)}-${String(date.getMonth()+1).padStart(2,"0")}`;
};
const counterKey = (companyId, month) => `${companyId || "company-default"}::${month}`;

export function createReferenceService({ getDatabase, createId, now = () => new Date() }) {
  if (typeof getDatabase !== "function" || typeof createId !== "function") {
    throw new TypeError("getDatabase et createId sont obligatoires.");
  }
  const db = () => getDatabase();

  function assignMissingOperationCodes() {
    const data = db();
    data.operation_counters ||= {};
    for (const entry of data.entries || []) {
      const match = String(entry.operation_code || "").match(/^(\d{2}-\d{2})-(\d{5})$/);
      if (match) {
        const key = counterKey(entry.company_id, match[1]);
        data.operation_counters[key] = Math.max(Number(data.operation_counters[key] || 0), Number(match[2]));
      }
    }
    const missing = (data.entries || []).filter(entry => !entry.operation_code)
      .sort((a,b) => new Date(a.system_entered_at || a.created_at || a.performed_at) - new Date(b.system_entered_at || b.created_at || b.performed_at));
    for (const entry of missing) {
      const stamp = entry.system_entered_at || entry.created_at || entry.performed_at || now().toISOString();
      const month = monthKey(stamp), key = counterKey(entry.company_id, month);
      data.operation_counters[key] = (Number(data.operation_counters[key]) || 0) + 1;
      entry.operation_code = `${month}-${String(data.operation_counters[key]).padStart(5,"0")}`;
    }
  }

  function nextReadableReference(prefix, dateValue = now()) {
    const data = db();
    data.reference_counters ||= {};
    const month = monthKey(dateValue), key = `${prefix}::${month}`;
    data.reference_counters[key] = (Number(data.reference_counters[key]) || 0) + 1;
    return `${prefix}-${month}-${String(data.reference_counters[key]).padStart(5,"0")}`;
  }

  function assignReadableReferences() {
    const data = db();
    data.reference_counters ||= {};
    const collections = [
      ["CO", data.companies ||= [], "company_ref"],
      ["STR", data.structures ||= [], "structure_ref"],
      ["EQ", data.equipment ||= [], "equipment_ref"],
      ["USR", (data.users ||= []).filter(user => user.id !== "local-admin"), "user_ref"],
      ["REG", data.registers ||= [], "register_ref"],
      ["AT", data.audit_events ||= [], "audit_ref"],
      ["EVT", data.operation_events ||= [], "event_ref"]
    ];
    for (const [prefix, items, field] of collections) {
      for (const item of items) {
        const match = String(item[field] || "").match(new RegExp("^" + prefix + "-(\\d{2}-\\d{2})-(\\d{5})$"));
        if (match) {
          const key = prefix + "::" + match[1];
          data.reference_counters[key] = Math.max(Number(data.reference_counters[key]) || 0, Number(match[2]));
        }
      }
    }
    for (const [prefix, items, field] of collections) {
      const missing = items.filter(item => !item[field])
        .sort((a,b) => new Date(a.created_at || a.timestamp || a.occurred_at || 0) - new Date(b.created_at || b.timestamp || b.occurred_at || 0));
      for (const item of missing) item[field] = nextReadableReference(prefix, item.created_at || item.timestamp || item.occurred_at || now());
    }
  }

  function readableIdFor(id) {
    if (!id) return "—";
    if (id === "local-admin") return "ADM-LOCAL";
    const data = db();
    const entry = data.entries?.find(item => item.id === id);
    const equipment = data.equipment?.find(item => item.id === id);
    const user = data.users?.find(item => item.id === id);
    const register = data.registers?.find(item => item.id === id);
    const company = data.companies?.find(item => item.id === id);
    const structure = data.structures?.find(item => item.id === id);
    const event = data.operation_events?.find(item => item.id === id);
    return entry?.operation_code || equipment?.equipment_ref || user?.user_ref || register?.register_ref ||
      company?.company_ref || structure?.structure_ref || event?.event_ref || "Référence interne";
  }

  function nextOperationCode(dateValue = now(), companyId = "company-default") {
    const data = db();
    data.operation_counters ||= {};
    const month = monthKey(dateValue), key = counterKey(companyId, month);
    data.operation_counters[key] = (Number(data.operation_counters[key]) || 0) + 1;
    return `${month}-${String(data.operation_counters[key]).padStart(5,"0")}`;
  }

  return { assignMissingOperationCodes, nextReadableReference, assignReadableReferences, readableIdFor, nextOperationCode };
}
