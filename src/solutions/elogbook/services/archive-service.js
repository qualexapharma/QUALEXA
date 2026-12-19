/**
 * Archive E-Logbook — format complet versionné.
 * Conserve tous les domaines persistés afin qu'une sauvegarde/restauration
 * ne perde pas les structures, registres ou événements complémentaires.
 */
export const ARCHIVE_SCHEMA_VERSION = 2;
export const ARCHIVE_COLLECTIONS = Object.freeze([
  "users", "companies", "structures", "equipment", "entries",
  "audit_events", "registers", "operation_events"
]);
export const ARCHIVE_COUNTERS = Object.freeze(["operation_counters", "reference_counters"]);

export function createArchiveSnapshot(database, metadata = {}) {
  if (!database || typeof database !== "object") {
    throw new TypeError("DATABASE_REQUIRED");
  }
  const snapshot = {
    application: "QUALEXA E-Logbook",
    archive_schema_version: ARCHIVE_SCHEMA_VERSION,
    exported_at: metadata.exportedAt || new Date().toISOString(),
    exported_by: metadata.exportedBy || "—"
  };
  for (const key of ARCHIVE_COLLECTIONS) {
    snapshot[key] = Array.isArray(database[key]) ? structuredClone(database[key]) : [];
  }
  for (const key of ARCHIVE_COUNTERS) {
    snapshot[key] = database[key] && typeof database[key] === "object"
      ? structuredClone(database[key]) : {};
  }
  snapshot.settings = database.settings && typeof database.settings === "object"
    ? structuredClone(database.settings)
    : { cleaning_validity_days: 7, company_structure: {} };
  return snapshot;
}

/**
 * Valide la structure et reconstruit un état complet. Les archives historiques
 * restent importables ; les champs absents reçoivent des valeurs neutres.
 * La fonction ne persiste rien et ne modifie jamais l'objet d'entrée.
 */
export function normalizeArchiveForRestore(archive, options = {}) {
  if (!archive || typeof archive !== "object" || Array.isArray(archive)) {
    throw new TypeError("INVALID_ARCHIVE");
  }
  if (!Array.isArray(archive.equipment) || !Array.isArray(archive.entries)) {
    throw new TypeError("ARCHIVE_EQUIPMENT_AND_ENTRIES_REQUIRED");
  }
  const data = {};
  for (const key of ARCHIVE_COLLECTIONS) {
    data[key] = Array.isArray(archive[key]) ? structuredClone(archive[key]) : [];
  }
  for (const key of ARCHIVE_COUNTERS) {
    data[key] = archive[key] && typeof archive[key] === "object"
      ? structuredClone(archive[key]) : {};
  }
  data.settings = {
    cleaning_validity_days: 7,
    company_structure: {},
    ...(archive.settings && typeof archive.settings === "object"
      ? structuredClone(archive.settings) : {})
  };
  data.companies = data.companies.length
    ? data.companies : [{ id: "company-default", name: "Entreprise par défaut" }];
  if (options.adminSeed) {
    data.users = data.users.filter(user =>
      user.username !== options.adminSeed.username && user.id !== options.adminSeed.id
    );
    data.users.unshift(structuredClone(options.adminSeed));
  }
  return data;
}
