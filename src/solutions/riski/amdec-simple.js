export const AMDEC_SCALE_MIN = 1;
export const AMDEC_SCALE_MAX = 5;
  // score: explique le rôle de cette fonction et les données qu'elle traite.
const score = (value, field) => {
  const number = Number(value);
  if (!Number.isInteger(number) || number < AMDEC_SCALE_MIN || number > AMDEC_SCALE_MAX) throw new RangeError(`QRI_${field.toUpperCase()}_MUST_BE_1_TO_5`);
  return number;
};
  // calculateNpr: explique le rôle de cette fonction et les données qu'elle traite.
export function calculateNpr({ severity, occurrence, detectability }) {
  return score(severity,"severity") * score(occurrence,"occurrence") * score(detectability,"detectability");
}
  // validateSimpleRisk: explique le rôle de cette fonction et les données qu'elle traite.
export function validateSimpleRisk(input = {}) {
  const errors = {};
  if (!String(input.failureMode ?? "").trim()) errors.failureMode = "Le mode de défaillance est obligatoire.";
  // field: explique le rôle de cette fonction et les données qu'elle traite.
  for (const field of ["severity","occurrence","detectability"]) {
    try { score(input[field],field); } catch { errors[field] = "La cotation doit être comprise entre 1 et 5."; }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}
  // list: explique le rôle de cette fonction et les données qu'elle traite.
const list = value => Array.isArray(value) ? value.map(x=>String(x).trim()).filter(Boolean) : String(value ?? "").split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean);
  // createSimpleRisk: explique le rôle de cette fonction et les données qu'elle traite.
export function createSimpleRisk(input = {}) {
  const validation = validateSimpleRisk(input);
  if (!validation.valid) throw Object.assign(new Error("QRI_SIMPLE_RISK_INVALID"), { errors: validation.errors });
  return {
    failureMode: String(input.failureMode).trim(),
    causes: list(input.causes),
    effects: list(input.effects),
    severity: score(input.severity,"severity"), occurrence: score(input.occurrence,"occurrence"),
    detectability: score(input.detectability,"detectability"),
    severityRationale: String(input.severityRationale ?? "").trim(),
    occurrenceRationale: String(input.occurrenceRationale ?? "").trim(),
    detectabilityRationale: String(input.detectabilityRationale ?? "").trim(),
    initialNpr: calculateNpr(input)
  };
}
