/**
 * Adaptateur de persistance localStorage pour la migration Q-Logbook.
 * Les règles de chargement sont alignées sur loadDB() historique.
 * Ce module reste parallèle au runtime historique jusqu'à validation complète.
 */
export const LEGACY_LOCAL_KEY = "elogbook_local_gmp_v3";
export const LEGACY_KEYS = ["elogbook_local_gmp_v2", "elogbook_local_gmp_v1"];

export function createLocalDatabase({
  storage = globalThis.localStorage,
  key = LEGACY_LOCAL_KEY,
  adminSeed,
  departments = [],
  ensurePredefinedRegisters = () => {},
  assignMissingOperationCodes = () => {},
  assignReadableReferences = () => {},
  saveNotice = () => {},
  now = () => new Date()
}) {
  if (!storage || !adminSeed) throw new TypeError("storage et adminSeed sont obligatoires.");

  let lastPersistedSnapshot = null;
  let lastLoadError = null;

  const emptyDatabase = () => ({
    users: [], equipment: [], entries: [], audit_events: [], operation_counters: {},
    reference_counters: {}, db_revision: 0,
    settings: { cleaning_validity_days: 7, company_structure: {} },
    companies: [{ id: "company-default", name: "Entreprise par défaut" }],
    structures: [], registers: [], operation_events: []
  });

  function normalizeDepartment(value) {
    return ({
      "Production LCQ": "Production", "Laboratoire CQ": "Contrôle qualité",
      "Contrôle Qualité": "Contrôle qualité", "Utilités": "Utilité",
      "Assurance Qualité": "Assurance qualité"
    })[value] || value || "Production";
  }

  function load() {
    let data;
    lastLoadError = null;
    try {
      let raw = storage.getItem(key);
      if (!raw) for (const legacyKey of LEGACY_KEYS) { raw = storage.getItem(legacyKey); if (raw) break; }
      const saved = JSON.parse(raw || "null");
      if (saved && typeof saved === "object") {
        const empty = emptyDatabase();
        data = {
          ...empty,
          ...saved,
          users: Array.isArray(saved.users) ? saved.users : [],
          equipment: Array.isArray(saved.equipment) ? saved.equipment : [],
          entries: Array.isArray(saved.entries) ? saved.entries : [],
          audit_events: Array.isArray(saved.audit_events) ? saved.audit_events : [],
          operation_counters: saved.operation_counters || {},
          reference_counters: saved.reference_counters || {},
          db_revision: Number(saved.db_revision) || 0,
          settings: { ...empty.settings, ...(saved.settings || {}) },
          companies: Array.isArray(saved.companies) && saved.companies.length ? saved.companies : empty.companies,
          structures: Array.isArray(saved.structures) ? saved.structures : [],
          registers: Array.isArray(saved.registers) ? saved.registers : [],
          operation_events: Array.isArray(saved.operation_events) ? saved.operation_events : []
        };
      } else data = emptyDatabase();
    } catch (error) {
      // Fail closed: ne jamais remplacer silencieusement une sauvegarde illisible.
      lastLoadError = { code: "DATABASE_JSON_INVALID", message: "La sauvegarde locale est illisible ; aucune donnée existante n'a été écrasée.", cause: error?.name || "Error" };
      data = emptyDatabase();
    }

    data.users = data.users.filter(user => user.username !== "admin" && user.id !== "local-admin");
    data.users.unshift({ ...adminSeed });
    data.equipment.forEach(item => {
      item.department = normalizeDepartment(item.department);
      if (!item.equipment_type) item.equipment_type = "process";
    });
    data.users.forEach(user => {
      if (user.role !== "global_admin") user.department = normalizeDepartment(user.department);
    });
    data.entries.forEach(entry => {
      if (!entry.department) entry.department = entry.equipment?.department || "Production";
      entry.department = normalizeDepartment(entry.department);
      if (!entry.realizer_name) entry.realizer_name = entry.created_by_name || "Non renseigné";
      if (entry.status === "Vérifié" && !entry.verified_by_qa_at) entry.status = "En attente de vérification AQ";
      if (entry.status === "En attente de vérification") entry.status = "En attente de vérification structure";
      if (entry.status === "Vérifié AQ") entry.status = "Opération vérifiée AQ";
      if (entry.cancelled_at && entry.status !== "Annulé") entry.status = "Annulé";
      if (!entry.operation_start_at) entry.operation_start_at = entry.performed_at || entry.created_at || now().toISOString();
      if (!entry.declaration_at) entry.declaration_at = entry.operation_start_at;
      if (entry.late_entry === undefined) entry.late_entry = false;
      if (!entry.system_entered_at) entry.system_entered_at = entry.created_at || now().toISOString();
    });

    data.companies = Array.isArray(data.companies) && data.companies.length
      ? data.companies : [{ id: "company-default", name: "Entreprise par défaut" }];
    const defaultCompany = data.companies[0].id;
    data.users.forEach(user => { if (user.role !== "global_admin" && !user.company_id) user.company_id = defaultCompany; });
    data.equipment.forEach(item => { if (!item.company_id) item.company_id = defaultCompany; });
    data.entries.forEach(entry => {
      if (!entry.company_id) entry.company_id = data.equipment.find(item => item.id === entry.equipment_id)?.company_id || defaultCompany;
    });

    data.settings ||= {};
    data.settings.company_structure ||= {};
    if (data.settings.cleaning_validity_days !== undefined && data.settings.cleaning_validity_days !== null &&
        !Object.keys(data.settings.company_structure).length) {
      const legacyDays = Number(data.settings.cleaning_validity_days);
      const migratedDays = Number.isFinite(legacyDays) && legacyDays >= 0 ? legacyDays : 7;
      for (const company of data.companies) for (const department of departments) {
        data.settings.company_structure[`${company.id}::${department}`] = { cleaning_max_days: migratedDays };
      }
    }
    for (const config of Object.values(data.settings.company_structure)) {
      if (config && config.cleaning_max_days === undefined && config.cleaning_validity_days !== undefined) {
        config.cleaning_max_days = Number(config.cleaning_validity_days) || 0;
      }
      if (config) delete config.cleaning_validity_days;
    }
    delete data.settings.cleaning_validity_days;

    assignMissingOperationCodes(data);
    ensurePredefinedRegisters(data);
    assignReadableReferences(data);

    for (const equipment of data.equipment) {
      const exact = data.structures.find(structure =>
        structure.id === equipment.structure_id && structure.company_id === equipment.company_id &&
        structure.name === equipment.department && structure.active !== false);
      const byCompanyAndName = data.structures.find(structure =>
        structure.company_id === equipment.company_id && structure.name === equipment.department && structure.active !== false);
      if (!exact && byCompanyAndName) equipment.structure_id = byCompanyAndName.id;
    }
    lastPersistedSnapshot = lastLoadError ? null : JSON.stringify(data);
    if (!lastLoadError) save(data);
    return data;
  }

  function save(data) {
    if (!data || typeof data !== "object") throw new TypeError("Une base de données valide est obligatoire.");
    const previous = lastPersistedSnapshot || storage.getItem(key) || JSON.stringify(data);
    try {
      data.db_revision = (Number(data.db_revision) || 0) + 1;
      const serialized = JSON.stringify(data);
      storage.setItem(key, serialized);
      lastPersistedSnapshot = serialized;
      return true;
    } catch (error) {
      try {
        const restored = JSON.parse(previous);
        for (const property of Object.keys(data)) delete data[property];
        Object.assign(data, restored);
      } catch (restoreError) {
        saveNotice(restoreError);
      }
      saveNotice(error);
      return false;
    }
  }

  return { load, save, emptyDatabase, normalizeDepartment, getLastLoadError: () => lastLoadError };
}
