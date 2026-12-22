/**
 * Archive E-Logbook — format versionné et compatible avec les archives historiques v3/v4.
 * Le service prépare les données ; le contrôleur conserve la décision d'import,
 * le backup préalable, la persistance et le rechargement de l'application.
 */
export const ARCHIVE_SCHEMA_VERSION = 2;
export const LEGACY_ARCHIVE_SCHEMA_VERSIONS = Object.freeze([3, 4]);
export const ARCHIVE_COLLECTIONS = Object.freeze([
  "users", "companies", "structures", "equipment", "reagents", "spare_parts", "entries",
  "audit_events", "registers", "operation_events"
]);
export const ARCHIVE_COUNTERS = Object.freeze(["operation_counters", "reference_counters"]);

const clone = value => structuredClone(value);

export function createArchiveSnapshot(database, metadata = {}) {
  if (!database || typeof database !== "object") throw new TypeError("DATABASE_REQUIRED");
  const snapshot = {
    application: metadata.application || "QUALEXA E-Logbook",
    version: metadata.version || "10.01",
    schema_version: metadata.schemaVersion || 4,
    archive_schema_version: ARCHIVE_SCHEMA_VERSION,
    mode: metadata.mode || "Local – stockage navigateur",
    exported_at: metadata.exportedAt || new Date().toISOString(),
    exported_by: metadata.exportedBy || "—",
    notice: metadata.notice || "Export généré depuis QUALEXA E-Logbook."
  };
  for (const key of ARCHIVE_COLLECTIONS) {
    const collection = Array.isArray(database[key]) ? database[key] : [];
    snapshot[key] = key === "users"
      ? collection.filter(user => user.role !== "global_admin").map(user => {
          const copy = clone(user);
          delete copy.password;
          return copy;
        })
      : clone(collection);
  }
  for (const key of ARCHIVE_COUNTERS) {
    snapshot[key] = database[key] && typeof database[key] === "object" ? clone(database[key]) : {};
  }
  snapshot.settings = database.settings && typeof database.settings === "object"
    ? clone(database.settings) : { company_structure: {} };
  return snapshot;
}

/**
 * Reproduit les règles historiques d'import v3/v4 sans modifier l'archive ni
 * la base active. Le contrôleur doit persister le résultat seulement après
 * validation et création d'un backup préalable.
 */
export function normalizeArchiveForRestore(archive, options = {}) {
  if (!archive || typeof archive !== "object" || Array.isArray(archive)) {
    throw new TypeError("INVALID_ARCHIVE");
  }
  const schemaVersion = Number(archive.schema_version || 3);
  if (!LEGACY_ARCHIVE_SCHEMA_VERSIONS.includes(schemaVersion)) {
    throw new TypeError("INVALID_OR_UNSUPPORTED_ARCHIVE_SCHEMA");
  }
  if (!Array.isArray(archive.equipment) || !Array.isArray(archive.entries)) {
    throw new TypeError("ARCHIVE_EQUIPMENT_AND_ENTRIES_REQUIRED");
  }
  if ((Array.isArray(archive.users) ? archive.users : []).some(user => user.role === "global_admin")) {
    throw new TypeError("ARCHIVE_GLOBAL_ADMIN_FORBIDDEN");
  }

  const data = {};
  for (const key of ARCHIVE_COLLECTIONS) {
    data[key] = Array.isArray(archive[key]) ? clone(archive[key]) : [];
  }
  for (const key of ARCHIVE_COUNTERS) {
    data[key] = archive[key] && typeof archive[key] === "object" ? clone(archive[key]) : {};
  }

  const adminSeed = options.adminSeed || options.currentDatabase?.users?.find(user => user.role === "global_admin");
  data.users = data.users.map(user => {
    const copy = { ...user };
    delete copy.password;
    if (!copy.password_hash) copy.password_reset_required = true;
    return copy;
  });
  if (adminSeed) {
    data.users = data.users.filter(user => user.username !== adminSeed.username && user.id !== adminSeed.id);
    data.users.push(clone(adminSeed));
  }

  data.entries = data.entries.map(entry => {
    const linked = data.equipment.find(item =>
      item.company_id === entry.company_id &&
      (entry.equipment_id ? item.id === entry.equipment_id : item.code === entry.equipment_code)
    ) || {};
    return {
      ...entry,
      department: entry.department || linked.department || "Production",
      equipment_code: entry.equipment_code || linked.code || "—",
      equipment_name: entry.equipment_name || linked.name || "",
      realizer_name: entry.realizer_name || entry.created_by_name || "Non renseigné",
      realization_signed_at: entry.realization_signed_at || entry.signed_at || null,
      realization_signed_by: entry.realization_signed_by || entry.signed_by || null,
      realization_signed_by_id: entry.realization_signed_by_id || entry.signed_by_id || null,
      verified_by: entry.verified_by || entry.verified_by_name || null
    };
  });

  const current = options.currentDatabase || {};
  const oldAudit = Array.isArray(current.audit_events) ? current.audit_events : [];
  const incomingAudit = data.audit_events;
  data.audit_events = [
    ...oldAudit.map(clone),
    ...incomingAudit.filter(event => !oldAudit.some(old => old.id && old.id === event.id))
  ];
  const maxCounters = (oldValues, newValues) => Object.fromEntries(
    [...new Set([...Object.keys(oldValues || {}), ...Object.keys(newValues || {})])]
      .map(key => [key, Math.max(Number(oldValues?.[key]) || 0, Number(newValues?.[key]) || 0)])
  );
  data.operation_counters = maxCounters(current.operation_counters, data.operation_counters);
  data.reference_counters = maxCounters(current.reference_counters, data.reference_counters);
  data.settings = {
    company_structure: {},
    ...(archive.settings && typeof archive.settings === "object" ? clone(archive.settings) : {})
  };
  data.companies = data.companies.length
    ? data.companies : [{ id: "company-default", name: "Entreprise par défaut" }];
  data.schema_version = 4;
  return data;
}
