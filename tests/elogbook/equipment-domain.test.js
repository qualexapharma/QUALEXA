import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeEquipmentInput,
  validateEquipmentInput,
  buildEquipmentRecord
} from "../../src/solutions/elogbook/services/equipment-domain.js";

const company = { id: "co-1" };
const structure = { id: "str-1", company_id: "co-1", name: "Production", active: true };
const admin = { id: "admin", role: "global_admin" };
const verifier = { id: "v1", role: "structure_verifier", company_id: "co-1", structure_id: "str-1" };
const base = { code: " EQ-01 ", name: " Cuve ", department: " Production ", company_id: "co-1", equipment_type: "process", status: "Disponible" };
const context = { user: admin, companies: [company], structures: [structure], equipment: [] };

test("normalise les champs textuels sans modifier les autres propriétés", () => {
  assert.deepEqual(normalizeEquipmentInput(base), {
    ...base, code: "EQ-01", name: "Cuve", department: "Production",
    company_id: "co-1", equipment_type: "process", status: "Disponible"
  });
});

test("accepte un équipement valide pour l'administrateur", () => {
  assert.equal(validateEquipmentInput(base, context).valid, true);
});

test("refuse un code déjà utilisé dans la même entreprise sans tenir compte de la casse", () => {
  const result = validateEquipmentInput(base, {
    ...context, equipment: [{ id: "other", company_id: "co-1", code: "eq-01" }]
  });
  assert.ok(result.errors.includes("DUPLICATE_CODE"));
});

test("refuse une structure inactive ou inconnue", () => {
  const result = validateEquipmentInput(base, {
    ...context, structures: [{ ...structure, active: false }]
  });
  assert.ok(result.errors.includes("UNKNOWN_OR_INACTIVE_STRUCTURE"));
});

test("limite le vérificateur à sa société et sa structure", () => {
  const result = validateEquipmentInput(base, {
    ...context, user: { ...verifier, structure_id: "str-other" }
  });
  assert.ok(result.errors.includes("OUT_OF_SCOPE"));
});

test("refuse un type d'équipement non autorisé", () => {
  const result = validateEquipmentInput({ ...base, equipment_type: "unknown" }, context);
  assert.ok(result.errors.includes("INVALID_EQUIPMENT_TYPE"));
});

test("conserve les références et la date de création lors d'une modification", () => {
  const existing = {
    id: "eq-1", equipment_ref: "EQ-26-12-00001",
    created_at: "2026-01-01T00:00:00.000Z",
    cleaning_tracking_started_at: "2026-01-02T00:00:00.000Z"
  };
  const record = buildEquipmentRecord(base, {
    existing, structure, id: "ignored", reference: "ignored",
    now: "2026-12-19T12:00:00.000Z"
  });
  assert.equal(record.id, "eq-1");
  assert.equal(record.equipment_ref, existing.equipment_ref);
  assert.equal(record.created_at, existing.created_at);
  assert.equal(record.cleaning_tracking_started_at, existing.cleaning_tracking_started_at);
});

test("exige les métadonnées techniques pour construire un nouvel équipement", () => {
  assert.throws(() => buildEquipmentRecord(base, {}), /EQUIPMENT_ID_REQUIRED/);
});

test("refuse au vérificateur de structure la création d'un équipement", () => {
  const result = validateEquipmentInput(base, { ...context, user: verifier });
  assert.ok(result.errors.includes("CREATE_FORBIDDEN"));
});
test("refuse la modification du code équipement existant", () => {
  const existing = { id: "eq-1", code: "EQ-01" };
  const result = validateEquipmentInput({ ...base, code: "EQ-02" }, { ...context, existing });
  assert.ok(result.errors.includes("CODE_IMMUTABLE"));
});
test("autorise le rôle historique structure_moderator à créer un équipement", () => {
  const moderator = { id: "m1", role: "structure_moderator", company_id: "co-1" };
  const result = validateEquipmentInput(base, { ...context, user: moderator });
  assert.equal(result.valid, true);
});

test("ne démarre pas le suivi nettoyage à la création et conserve une date historique en modification", () => {
  const existing = {
    id: "eq-1", equipment_ref: "EQ-26-12-00001",
    created_at: "2026-01-01T00:00:00.000Z",
    cleaning_tracking_started_at: "2026-01-02T00:00:00.000Z"
  };
  const record = buildEquipmentRecord(base, { existing, structure, now: "2026-12-20T10:00:00.000Z" });
  assert.equal(record.cleaning_tracking_started_at, existing.cleaning_tracking_started_at);
  const created = buildEquipmentRecord(base, { id: "eq-new", reference: "EQ-NEW", structure, now: "2026-12-20T10:00:00.000Z" });
  assert.equal(created.cleaning_tracking_started_at, null);
});
