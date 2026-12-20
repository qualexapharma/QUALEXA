/**
 * Services de gestion des entreprises et structures extraits du runtime E-Logbook.
 * Les effets d'interface, l'audit et la persistance restent orchestrés par le contrôleur.
 */
export function createOrganizationService({
  getDatabase,
  createId,
  nextReadableReference,
  departments = [],
  now = () => new Date()
}) {
  if (typeof getDatabase !== "function" || typeof createId !== "function" ||
      typeof nextReadableReference !== "function") {
    throw new TypeError("Les dépendances de gestion organisationnelle sont obligatoires.");
  }
  if (!Array.isArray(departments)) throw new TypeError("Le référentiel des structures doit être une liste.");
  const db = () => {
    const database = getDatabase();
    if (!database || typeof database !== "object") throw new TypeError("DATABASE_REQUIRED");
    database.companies = Array.isArray(database.companies) ? database.companies : [];
    database.structures = Array.isArray(database.structures) ? database.structures : [];
    database.users = Array.isArray(database.users) ? database.users : [];
    database.equipment = Array.isArray(database.equipment) ? database.equipment : [];
    database.entries = Array.isArray(database.entries) ? database.entries : [];
    database.settings = database.settings && typeof database.settings === "object" ? database.settings : {};
    database.settings.company_structure = database.settings.company_structure &&
      typeof database.settings.company_structure === "object" ? database.settings.company_structure : {};
    return database;
  };

  function defaultStructureSettings() {
    return { cleaning_validity_days: 7, cleaning_max_days: 7, cleaning_max_lots: 0 };
  }

  function createCompany(name) {
    const database = db();
    const normalizedName = String(name ?? "").trim();
    if (!normalizedName) return { ok: false, reason: "name_required" };
    if (database.companies.some(company =>
      String(company.name || "").trim().toLocaleLowerCase("fr") === normalizedName.toLocaleLowerCase("fr"))) {
      return { ok: false, reason: "duplicate_company" };
    }
    const id = createId();
    const company = { id, name: normalizedName, company_ref: nextReadableReference("CO") };
    const structures = departments.map((department, index) => ({
      id: id + "-" + (index + 1),
      structure_ref: nextReadableReference("STR"),
      company_id: id,
      name: department,
      active: true
    }));
    database.companies.push(company);
    database.structures.push(...structures);
    for (const department of departments) {
      database.settings.company_structure[id + "::" + department] = defaultStructureSettings();
    }
    return { ok: true, company, structures };
  }

  function createStructure({ companyId, name, isManager, isModerator, currentCompanyId } = {}) {
    const database = db();
    if (!isManager) return { ok: false, reason: "forbidden" };
    const normalizedName = String(name ?? "").trim();
    if (!companyId || !normalizedName) return { ok: false, reason: "required_fields" };
    if (!database.companies.some(company => company.id === companyId)) {
      return { ok: false, reason: "company_not_found" };
    }
    if (isModerator && companyId !== currentCompanyId) return { ok: false, reason: "company_scope" };
    if (database.structures.some(structure =>
      structure.company_id === companyId &&
      String(structure.name ?? "").trim().toLocaleLowerCase("fr") === normalizedName.toLocaleLowerCase("fr"))) {
      return { ok: false, reason: "duplicate_structure" };
    }
    const structure = {
      id: createId(),
      structure_ref: nextReadableReference("STR"),
      company_id: companyId,
      name: normalizedName,
      active: true,
      created_at: now().toISOString()
    };
    database.structures.push(structure);
    database.settings.company_structure[companyId + "::" + normalizedName] = defaultStructureSettings();
    return { ok: true, structure };
  }

  function toggleStructure(id, { isManager, isModerator, currentCompanyId } = {}) {
    const database = db();
    if (!isManager) return { ok: false, reason: "forbidden" };
    const structure = database.structures.find(item => item.id === id);
    if (!structure) return { ok: false, reason: "not_found" };
    if (isModerator && structure.company_id !== currentCompanyId) {
      return { ok: false, reason: "company_scope" };
    }
    const nextActive = structure.active === false;
    if (!nextActive) {
      const inUse = database.users.some(user => user.structure_id === id && user.active !== false) ||
        database.equipment.some(item => item.structure_id === id) ||
        database.entries.some(entry => entry.structure_id === id);
      if (inUse) return { ok: false, reason: "structure_in_use" };
    }
    structure.active = nextActive;
    return { ok: true, structure, active: nextActive };
  }

  return Object.freeze({ createCompany, createStructure, toggleStructure });
}
