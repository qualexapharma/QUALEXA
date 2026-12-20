import { validateEquipmentInput, buildEquipmentRecord } from "./equipment-domain.js";
import { getOperationActionEligibility } from "./operation-workflow-policy.js";
import { createArchiveSnapshot, normalizeArchiveForRestore } from "./archive-service.js";

/**
 * Façade applicative E-Logbook.
 * Elle compose les domaines extraits sans prendre le contrôle de l'UI historique.
 * Les mutations sont injectées afin de conserver le mécanisme de sauvegarde/audit
 * de l'application hôte et de rendre les effets de bord testables.
 */
export function createElogbookApplication({
  getDatabase,
  getCurrentUser,
  getPermissions,
  createId,
  nextReadableReference,
  now = () => new Date().toISOString(),
  save = () => {},
  audit = () => {},
  mode = () => "local"
} = {}) {
  for (const [name, value] of Object.entries({ getDatabase, getCurrentUser, getPermissions, createId, nextReadableReference })) {
    if (typeof value !== "function") throw new TypeError(`Dépendance obligatoire : ${name}`);
  }

  function database() {
    const value = getDatabase();
    if (!value || typeof value !== "object") throw new TypeError("DATABASE_REQUIRED");
    return value;
  }

  function validateEquipment(input, existing = null) {
    const db = database();
    return validateEquipmentInput(input, {
      existing,
      user: getCurrentUser(),
      mode: mode(),
      companies: db.companies || [],
      structures: db.structures || [],
      equipment: db.equipment || []
    });
  }

  function prepareEquipment(input, existing = null) {
    const validation = validateEquipment(input, existing);
    if (!validation.valid) return { ok: false, errors: validation.errors, normalized: validation.normalized };
    const record = buildEquipmentRecord(validation.normalized, {
      existing,
      structure: validation.structure,
      id: existing?.id || createId(),
      reference: existing?.equipment_ref || nextReadableReference("EQ"),
      now: now()
    });
    return { ok: true, record, errors: [] };
  }

  function operationEligibility(entry) {
    return getOperationActionEligibility(entry, getCurrentUser(), getPermissions());
  }

  function exportArchive(metadata = {}) {
    return createArchiveSnapshot(database(), {
      exportedAt: metadata.exportedAt || now(),
      exportedBy: metadata.exportedBy || getCurrentUser()?.full_name || "—"
    });
  }

  function validateRestore(archive) {
    try {
      return { ok: true, database: normalizeArchiveForRestore(archive) };
    } catch (error) {
      return { ok: false, code: error?.message || "INVALID_ARCHIVE" };
    }
  }

  function commitEquipment(input, existing = null, reason = "") {
    const prepared = prepareEquipment(input, existing);
    if (!prepared.ok) return prepared;
    const db = database();
    if (!Array.isArray(db.equipment)) db.equipment = [];
    if (existing) {
      const index = db.equipment.findIndex(item => item.id === existing.id);
      if (index < 0) return { ok: false, errors: ["EQUIPMENT_NOT_FOUND"] };
      db.equipment[index] = prepared.record;
    } else {
      db.equipment.push(prepared.record);
    }
    audit(existing ? "UPDATE" : "CREATE", "equipment", prepared.record.id,
      existing ? "Modification d'un équipement" : "Création d'un équipement", existing, prepared.record, reason);
    save();
    return { ok: true, record: prepared.record, errors: [] };
  }

  return Object.freeze({
    validateEquipment,
    prepareEquipment,
    commitEquipment,
    operationEligibility,
    exportArchive,
    validateRestore
  });
}
