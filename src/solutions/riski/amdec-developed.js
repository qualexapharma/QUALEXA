import { calculateNpr } from "./amdec-simple.js";
  // text: explique le rôle de cette fonction et les données qu'elle traite.
const text = value => String(value ?? "").trim();
  // list: explique le rôle de cette fonction et les données qu'elle traite.
const list = value => Array.isArray(value) ? value.map(text).filter(Boolean) : [];
  // createDevelopedRisk: explique le rôle de cette fonction et les données qu'elle traite.
export function createDevelopedRisk(input = {}) {
  const base = {
    processStep: text(input.processStep), functionOrElement: text(input.functionOrElement),
    failureMode: text(input.failureMode), causes: list(input.causes), effects: list(input.effects),
    existingPrevention: text(input.existingPrevention), existingDetection: text(input.existingDetection),
    severity: Number(input.severity), occurrence: Number(input.occurrence), detectability: Number(input.detectability),
    severityRationale: text(input.severityRationale), occurrenceRationale: text(input.occurrenceRationale),
    detectabilityRationale: text(input.detectabilityRationale)
  };
  if (!base.failureMode) throw new Error("QRI_FAILURE_MODE_REQUIRED");
  // field: explique le rôle de cette fonction et les données qu'elle traite.
  for (const field of ["severity","occurrence","detectability"]) {
    if (!Number.isInteger(base[field]) || base[field] < 1 || base[field] > 5) throw new RangeError(`QRI_${field.toUpperCase()}_MUST_BE_1_TO_5`);
  }
  if (!base.severityRationale || !base.occurrenceRationale || !base.detectabilityRationale) throw new Error("QRI_INITIAL_SCORE_RATIONALE_REQUIRED");
  return { ...base, initialNpr: calculateNpr(base), actions: [], residual: null };
}
  // addControlAction: explique le rôle de cette fonction et les données qu'elle traite.
export function addControlAction(risk, input = {}) {
  if (!risk || !Array.isArray(risk.actions)) throw new TypeError("QRI_RISK_REQUIRED");
  const description = text(input.description);
  if (!description) throw new Error("QRI_ACTION_DESCRIPTION_REQUIRED");
  const allowed = ["elimination","prevention","protection","detection","monitoring"];
  const type = allowed.includes(input.type) ? input.type : "prevention";
  const action = {
    id: text(input.id) || null, type, description, responsibleName: text(input.responsibleName),
    dueDate: text(input.dueDate), status: input.status || "planned",
    completionEvidence: text(input.completionEvidence), effectivenessResult: text(input.effectivenessResult)
  };
  risk.actions.push(action);
  return action;
}
  // assessResidualRisk: explique le rôle de cette fonction et les données qu'elle traite.
export function assessResidualRisk(risk, input = {}) {
  if (!risk || !Array.isArray(risk.actions)) throw new TypeError("QRI_RISK_REQUIRED");
  // if: explique le rôle de cette fonction et les données qu'elle traite.
  if (!risk.actions.some(action => action.status === "completed" || action.status === "verified")) {
    throw new Error("QRI_RESIDUAL_REQUIRES_IMPLEMENTED_CONTROL");
  }
  const severity = Number(input.severity), occurrence = Number(input.occurrence), detectability = Number(input.detectability);
  // for: explique le rôle de cette fonction et les données qu'elle traite.
  for (const [field,value] of Object.entries({severity,occurrence,detectability})) {
    if (!Number.isInteger(value) || value < 1 || value > 5) throw new RangeError(`QRI_RESIDUAL_${field.toUpperCase()}_MUST_BE_1_TO_5`);
  }
  const rationales = {
    severityRationale: text(input.severityRationale), occurrenceRationale: text(input.occurrenceRationale),
    detectabilityRationale: text(input.detectabilityRationale)
  };
  if (Object.values(rationales).some(value => !value)) throw new Error("QRI_RESIDUAL_SCORE_RATIONALE_REQUIRED");
  risk.residual = { severity, occurrence, detectability, npr: calculateNpr({severity,occurrence,detectability}), ...rationales, acceptability: text(input.acceptability), assessedAt: input.assessedAt || new Date().toISOString() };
  return risk.residual;
}
