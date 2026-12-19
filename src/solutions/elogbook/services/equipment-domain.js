/**
 * Domaine E-Logbook — équipements.
 *
 * Extraction pure des règles de validation communes au formulaire historique.
 * Aucun accès DOM, stockage, horloge globale ou audit : l'adaptateur UI historique
 * n'est volontairement pas remplacé avant les tests de parité.
 */

export const EQUIPMENT_STATUSES = Object.freeze([
  "Disponible",
  "Propre",
  "Sale",
  "En maintenance",
  "Hors service",
  "En attente de qualification"
]);

export const EQUIPMENT_TYPES = Object.freeze(["process", "measurement"]);

export function normalizeEquipmentInput(input = {}) {
  return {
    ...input,
    code: String(input.code ?? "").trim(),
    name: String(input.name ?? "").trim(),
    department: String(input.department ?? "").trim(),
    company_id: String(input.company_id ?? "").trim(),
    equipment_type: String(input.equipment_type ?? "").trim(),
    status: String(input.status ?? "").trim()
  };
}

/**
 * Retourne une liste de codes d'erreur stables. L'ordre suit les contrôles
 * métier historiques ; l'interface peut traduire ces codes en messages.
 */
export function validateEquipmentInput(input, context = {}) {
  const d = normalizeEquipmentInput(input);
  const errors = [];
  const {
    existing = null,
    user = null,
    companies = [],
    structures = [],
    equipment = []
  } = context;

  const isAdmin = user?.role === "global_admin";
  const isModerator = user?.role === "qa_moderator";
  const isStructureVerifier = user?.role === "structure_verifier";

  if (!d.code || !d.name || !d.company_id || !d.department) {
    errors.push("REQUIRED_FIELDS");
  }

  if (existing && !(isAdmin || isStructureVerifier || isModerator)) {
    errors.push("EDIT_FORBIDDEN");
  }
  if (!existing && !(isAdmin || isStructureVerifier || isModerator)) {
    errors.push("CREATE_FORBIDDEN");
  }

  if (d.company_id && !companies.some(company => company.id === d.company_id)) {
    errors.push("UNKNOWN_COMPANY");
  }

  if (d.equipment_type && !EQUIPMENT_TYPES.includes(d.equipment_type)) {
    errors.push("INVALID_EQUIPMENT_TYPE");
  }

  const structure = structures.find(item =>
    item.company_id === d.company_id &&
    item.name === d.department &&
    item.active !== false
  );

  if (!structure) errors.push("UNKNOWN_OR_INACTIVE_STRUCTURE");

  if (!isAdmin && structure &&
      (structure.id !== user?.structure_id || d.company_id !== user?.company_id)) {
    errors.push("OUT_OF_SCOPE");
  }

  if (d.status && !EQUIPMENT_STATUSES.includes(d.status)) {
    errors.push("INVALID_STATUS");
  }

  const duplicate = equipment.some(item =>
    item.id !== existing?.id &&
    item.company_id === d.company_id &&
    String(item.code ?? "").trim().toLocaleLowerCase("fr") ===
      d.code.toLocaleLowerCase("fr")
  );
  if (duplicate) errors.push("DUPLICATE_CODE");

  return { valid: errors.length === 0, errors, normalized: d, structure };
}

/**
 * Construit la donnée métier sans l'enregistrer. Les identifiants, références
 * et dates restent injectés par l'adaptateur d'infrastructure.
 */
export function buildEquipmentRecord(input, context = {}) {
  const d = normalizeEquipmentInput(input);
  const { existing = null, structure, id, reference, now } = context;

  if (!id && !existing?.id) throw new TypeError("EQUIPMENT_ID_REQUIRED");
  if (!reference && !existing?.equipment_ref) throw new TypeError("EQUIPMENT_REFERENCE_REQUIRED");
  if (!now) throw new TypeError("EQUIPMENT_TIMESTAMP_REQUIRED");
  if (!structure?.id) throw new TypeError("EQUIPMENT_STRUCTURE_REQUIRED");

  return {
    ...d,
    id: existing?.id || id,
    equipment_ref: existing?.equipment_ref || reference,
    structure_id: structure.id,
    company_id: d.company_id,
    created_at: existing?.created_at || now,
    cleaning_tracking_started_at: existing?.cleaning_tracking_started_at || now,
    updated_at: now
  };
}
