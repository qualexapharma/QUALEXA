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
  const db = () => getDatabase();

  function createCompany(name) {
    const normalizedName = String(name ?? "").trim();
    if (!normalizedName) return { ok: false, reason: "name_required" };
    if (db().companies.some(company =>
      String(company.name || "").trim().toLowerCase() === normalizedName.toLowerCase())) {
      return { ok: false, reason: "duplicate_company" };
    }
    const id = createId();
    const company = { id, name: normalizedName, company_ref: nextReadableReference("CO") };
    db().companies.push(company);
    const structures = departments.map((department, index) => ({
      id: id + "-" + (index + 1),
      structure_ref: nextReadableReference("STR"),
      company_id: id,
      name: department,
      active: true
    }));
    db().structures = [...(db().structures || []), ...structures];
    db().settings = db().settings || { cleaning_validity_days: 7, company_structure: {} };
    db().settings.company_structure = db().settings.company_structure || {};
    for (const department of departments) {
      db().settings.company_structure[id + "::" + department] = {
        cleaning_validity_days: 7,
        cleaning_max_days: 7,
        cleaning_max_lots: 0
      };
    }
    return { ok: true, company, structures };
  }

  function createStructure({ companyId, name, isManager, isModerator, currentCompanyId }) {
    if (!isManager) return { ok: false, reason: "forbidden" };
    const normalizedName = String(name ?? "").trim();
    if (!companyId || !normalizedName) return { ok: false, reason: "required_fields" };
    if (isModerator && companyId !== currentCompanyId) return { ok: false, reason: "company_scope" };
    if ((db().structures || []).some(structure =>
      structure.company_id === companyId &&
      String(structure.name).trim().toLowerCase() === normalizedName.toLowerCase())) {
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
    db().structures = db().structures || [];
    db().structures.push(structure);
    db().settings.company_structure = db().settings.company_structure || {};
    db().settings.company_structure[companyId + "::" + normalizedName] = {
      cleaning_validity_days: 7,
      cleaning_max_days: 7,
      cleaning_max_lots: 0
    };
    return { ok: true, structure };
  }

  function toggleStructure(id, { isManager, isModerator, currentCompanyId }) {
    if (!isManager) return { ok: false, reason: "forbidden" };
    const structure = (db().structures || []).find(item => item.id === id);
    if (!structure) return { ok: false, reason: "not_found" };
    if (isModerator && structure.company_id !== currentCompanyId) {
      return { ok: false, reason: "company_scope" };
    }
    const nextActive = structure.active === false;
    if (!nextActive) {
      const inUse = db().users.some(user => user.structure_id === id && user.active !== false) ||
        db().equipment.some(item => item.structure_id === id) ||
        db().entries.some(entry => entry.structure_id === id);
      if (inUse) return { ok: false, reason: "structure_in_use" };
    }
    structure.active = nextActive;
    return { ok: true, structure, active: nextActive };
  }

  return { createCompany, createStructure, toggleStructure };
}
