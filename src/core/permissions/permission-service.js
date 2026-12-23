/**
 * Service d'habilitations extrait de js/09-users-permissions.js.
 * Les règles de périmètre sont alignées sur le runtime historique.
 */
export function createPermissionService({ getDatabase, getCurrentUser, getMode = () => "local" }) {
  const db = () => getDatabase();
  const user = () => getCurrentUser();
  // Compatibilité : les anciens comptes n’ont qu’un rôle principal ; les nouveaux peuvent en cumuler plusieurs.
  const hasRole = role => Array.isArray(user()?.roles) ? user().roles.includes(role) : user()?.role === role;
  const isAdmin = () => hasRole("global_admin") || (getMode() === "local" && user()?.id === "local-admin");
  const isQA = () => hasRole("quality_assurance");
  const isVerifier = () => hasRole("structure_verifier");
  const isModerator = () => hasRole("structure_moderator") && !!user()?.company_id;
  const isCollaborator = () => hasRole("collaborator");
  const companyName = id => id === "*" ? "Toutes les entreprises" : (db().companies.find(company => company.id === id)?.name || "Entreprise par défaut");
  const sameCompany = object => isAdmin() || object?.company_id === user()?.company_id;
  const canManageUsers = () => isAdmin() || isModerator();
  const canManageScopedUser = target => isAdmin() || (isModerator() && target.company_id === user().company_id && !(Array.isArray(target.roles)?target.roles:[target.role]).some(role => ["global_admin","structure_moderator"].includes(role)));

  function qaCanAccessStructure(structureId, department, companyId) {
    if (!isQA() || companyId !== user()?.company_id) return false;
    // L’AQ n’hérite jamais automatiquement de toutes les structures de son entreprise.
    // Les comptes historiques sans liste explicite sont limités à leur structure d’affectation.
    const allowed = Array.isArray(user().authorized_structure_ids)
      ? user().authorized_structure_ids
      : (user().structure_id ? [user().structure_id] : []);
    const structure = (db().structures || []).find(item =>
      item.company_id === companyId && (item.id === structureId || item.name === department));
    return !!structure && allowed.includes(structure.id);
  }

  function canSeeDepartment(department, companyId = null, structureId = null) {
    if (isAdmin()) return true;
    if (!sameCompany({ company_id: companyId })) return false;
    if (isModerator()) return true;
    if (isQA()) return qaCanAccessStructure(structureId, department, companyId);
    const userStructure = String(user()?.structure_id || "").trim();
    const targetStructure = String(structureId || "").trim();
    if (userStructure && targetStructure) return userStructure === targetStructure;
    return String(user()?.department || "").trim() === String(department || "").trim();
  }

  function canSeeEquipment(equipment) {
    if (!equipment || equipment.deleted) return false;
    if (isAdmin()) return true;
    if (!sameCompany(equipment) || !canSeeSite(equipment)) return false;
    if (isModerator()) return true;
    if (isQA()) return qaCanAccessStructure(equipment.structure_id, equipment.department, equipment.company_id);
    const userStructure = String(user()?.structure_id || "").trim();
    const equipmentStructure = String(equipment.structure_id || "").trim();
    if (userStructure && equipmentStructure) return userStructure === equipmentStructure;
    return String(user()?.department || "").trim() === String(equipment.department || "").trim();
  }

  // Un site affecté au compte constitue un second verrou, après l’entreprise et la structure.
  // Les anciennes données sans site restent compatibles pour les comptes sans site affecté.
  function canSeeSite(record) {
    const assignedSite = String(user()?.site_id || "").trim();
    if (isAdmin() || !assignedSite) return true;
    const linked = record?.equipment || (record?.equipment_id
      ? db().equipment.find(item => item.id === record.equipment_id)
      : db().equipment.find(item => item.company_id === record?.company_id && item.code === record?.equipment_code));
    const recordSite = String(record?.site_id || linked?.site_id || "").trim();
    return !!recordSite && recordSite === assignedSite;
  }

  const canSeeEntry = entry => !!entry && !entry.deleted && sameCompany(entry) && canSeeSite(entry) && canSeeDepartment(
    entry.department || entry.equipment?.department,
    entry.company_id,
    entry.structure_id || entry.equipment?.structure_id
  );

  function canVerifyStructure(entry) {
    return !!entry && hasRole("structure_verifier") && sameCompany(entry) &&
      user().company_id === entry.company_id &&
      ((user().structure_id && entry.structure_id)
        ? user().structure_id === entry.structure_id
        : user().department === entry.department) &&
      entry.status === "En attente de vérification structure" &&
      !!entry.realization_signed_at && !entry.verified_at &&
      entry.realization_signed_by_id !== user().id;
  }

  function cleaningDays(companyId, department) {
    const config = db().settings.company_structure?.[`${companyId}::${department}`] || {};
    const value = Number(config.cleaning_max_days || 0);
    return Number.isFinite(value) && value > 0 ? value : 0;
  }

  const roleLabel = target => (Array.isArray(target.roles)&&target.roles.length ? target.roles : [target.role]).map(role => role === "global_admin" ? "Administrateur global" : role === "quality_assurance" ? "Assurance qualité – Vérificateur AQ" : role === "structure_moderator" ? `Modérateur entreprise – ${companyName(target.company_id)}` : role === "structure_verifier" ? `Vérificateur – ${target.department} – ${companyName(target.company_id)}` : role === "devi_investigator" ? "Collaborateur – Investigateur (DEVI)" : role === "devi_lead_investigator" ? "Collaborateur – Investigateur principal (DEVI)" : `Collaborateur – ${target.department} – ${companyName(target.company_id)}`).join(" + ");

  return {
    isAdmin, isQA, isVerifier, isModerator, isCollaborator, companyName, sameCompany,
    canManageUsers, canManageScopedUser, qaCanAccessStructure, canSeeDepartment, canSeeSite,
    canSeeEquipment, canSeeEntry, canVerifyStructure, cleaningDays, roleLabel
  };
}
