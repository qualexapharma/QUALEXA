import { hasModuleAccess } from "../../core/permissions/module-access.js";

const normalize = value => String(value ?? "").trim().toLocaleLowerCase("fr");
const splitLots = value => [...new Set(String(value ?? "").split(/[;,\n]+/).map(x => x.trim()).filter(Boolean))];

export function buildProductIndex(deviations = []) {
  const products = new Map();
  for (const deviation of Array.isArray(deviations) ? deviations : []) {
    const name = String(deviation?.designation || deviation?.product || "").trim();
    const companyId = String(deviation?.companyId || deviation?.company_id || "").trim();
    if (!name || !companyId) continue;
    const key = companyId + "::" + normalize(name);
    let product = products.get(key);
    if (!product) {
      product = { companyId, name, normalizedName: normalize(name), deviationIds: new Set(), eventIds: new Set(), lots: new Set() };
      products.set(key, product);
    }
    if (deviation.id) {
      if (deviation.sourceType === "event") product.eventIds.add(deviation.id);
      else product.deviationIds.add(deviation.id);
    }
    for (const lot of splitLots(deviation.lots)) product.lots.add(lot);
  }
  return [...products.values()].map(product => ({
    companyId: product.companyId,
    name: product.name,
    normalizedName: product.normalizedName,
    deviationIds: [...product.deviationIds],
    eventIds: [...product.eventIds],
    lots: [...product.lots]
  })).sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

export function getProductDeviationLots(deviations = [], companyId, productName) {
  const target = normalize(productName);
  const rows = new Map();
  for (const deviation of Array.isArray(deviations) ? deviations : []) {
    if (String(deviation?.companyId || deviation?.company_id || "") !== String(companyId || "")) continue;
    if (normalize(deviation?.designation || deviation?.product) !== target) continue;
    const lots = splitLots(deviation.lots);
    for (const lot of (lots.length ? lots : ["Lot non renseigné"])) {
      const key = normalize(lot);
      if (!rows.has(key)) rows.set(key, { lot, deviations: [] });
      if (deviation.id && !rows.get(key).deviations.some(item => item.id === deviation.id)) {
        rows.get(key).deviations.push({ id: deviation.id, number: deviation.number || "Référence non renseignée" });
      }
    }
  }
  return [...rows.values()].sort((a, b) => a.lot.localeCompare(b.lot, "fr"));
}

export function createElogbookDeviBridge({ getDatabase, getCurrentUser, canSeeEntry } = {}) {
  if (typeof getDatabase !== "function" || typeof getCurrentUser !== "function" || typeof canSeeEntry !== "function") {
    throw new TypeError("Dépendances obligatoires pour le pont E-Logbook / DEVI.");
  }
  function queryDeviationEvidence({ companyId, product, lots = [] } = {}) {
    const user = getCurrentUser();
    if (!hasModuleAccess(user, "devi") || !hasModuleAccess(user, "elogbook")) {
      return { allowed: false, reason: "Accès croisé refusé : habilitations DEVI et E-Logbook requises.", entries: [] };
    }
    const globalAdmin = user?.role === "global_admin" || user?.id === "local-admin";
    if (!companyId || !product || (!globalAdmin && (!user?.company_id || user.company_id !== companyId))) {
      return { allowed: false, reason: "Périmètre entreprise non autorisé.", entries: [] };
    }
    const db = getDatabase();
    const requestedLots = new Set((Array.isArray(lots) ? lots : splitLots(lots)).map(normalize));
    const visible = (Array.isArray(db?.entries) ? db.entries : []).filter(entry => {
      if (!canSeeEntry(entry) || entry.company_id !== companyId) return false;
      if (normalize(entry.product) !== normalize(product)) return false;
      return requestedLots.size === 0 || requestedLots.has(normalize(entry.batch));
    });
    const visibleIds = new Set(visible.map(entry => entry.id));
    const audit = (Array.isArray(db?.audit_events) ? db.audit_events : [])
      .filter(event => visibleIds.has(event.record_id))
      .map(event => ({
        id: event.id, recordId: event.record_id, auditReference: event.audit_ref || "",
        at: event.occurred_at || event.timestamp || "",
        actor: event.actor_name || "—", action: event.action || event.action_type || "—",
        summary: event.summary || event.description || event.table_name || "Modification enregistrée",
        reason: event.reason || "",
        oldValue: event.old_value ?? null,
        newValue: event.new_value ?? null,
        hash: event.hash || null,
        previousHash: event.previous_hash || null
      }));
    const operationEvents = (Array.isArray(db?.operation_events) ? db.operation_events : [])
      .filter(event => visibleIds.has(event.operation_id || event.entry_id))
      .map(event => ({
        id: event.id, recordId: event.operation_id || event.entry_id,
        at: event.occurred_at || event.at || event.created_at || "",
        actor: event.actor_name || event.actor || "—",
        action: event.action || event.event_type || event.status || "Événement de workflow",
        summary: event.summary || event.comment || event.reason || ""
      }));
    const traceById = new Map();
    for (const event of [...audit, ...operationEvents]) {
      if (!traceById.has(event.recordId)) traceById.set(event.recordId, []);
      traceById.get(event.recordId).push(event);
    }
    return {
      allowed: true,
      entries: visible.map(entry => ({
        id: entry.id, reference: entry.operation_code || entry.reference || entry.id,
        type: entry.type || "—", product: entry.product || "", batch: entry.batch || "",
        performedAt: entry.performed_at || entry.declaration_at || "",
        startedAt: entry.operation_start_at || "", endedAt: entry.operation_end_at || "",
        status: entry.status || "—", equipment: entry.equipment_name || entry.equipment_code || "—",
        department: entry.department || "—",
        traceability: (traceById.get(entry.id) || []).sort((a, b) => String(a.at).localeCompare(String(b.at)))
      }))
    };
  }
  return Object.freeze({ queryDeviationEvidence });
}
