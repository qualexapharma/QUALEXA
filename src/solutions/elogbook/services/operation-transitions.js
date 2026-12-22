import { canRejectOperation, canCorrectOperation, OPERATION_STATUSES, WORKFLOW_STAGES } from "./operation-workflow-policy.js";

const iso = value => value instanceof Date ? value.toISOString() : new Date(value).toISOString();

/** Prépare un retour pour correction sans muter l'enregistrement source. */
export function prepareOperationRejection(entry, user, permissions, { reason = "", now = () => new Date().toISOString() } = {}) {
  if (!canRejectOperation(entry, user, permissions)) return { ok: false, code: "NOT_AUTHORIZED" };
  if (!String(reason || "").trim()) return { ok: false, code: "REASON_REQUIRED" };
  const at = iso(now());
  const rejection = {
    at, by: user.full_name, by_id: user.id,
    stage: entry.workflow_stage, reason: String(reason || "").trim()
  };
  return {
    ok: true,
    entry: {
      ...entry,
      rejection_history: [...(Array.isArray(entry.rejection_history) ? entry.rejection_history : []), rejection],
      rejected_at: at,
      rejected_by: user.full_name,
      rejected_by_id: user.id,
      rejected_stage: entry.workflow_stage,
      rejection_reason: rejection.reason,
      status: OPERATION_STATUSES.RETURNED,
      workflow_stage: WORKFLOW_STAGES.CORRECTION
    }
  };
}

/** Prépare une correction en conservant l'historique et en réinitialisant le circuit de signature. */
export function prepareOperationCorrection(entry, user, input, { now = () => new Date().toISOString() } = {}) {
  if (!canCorrectOperation(entry, user)) return { ok: false, code: "NOT_AUTHORIZED" };
  const description = String(input?.description || "").trim();
  const performed = input?.performed_at;
  if (!description || !performed) return { ok: false, code: "REQUIRED_FIELDS" };
  const current = new Date(now());
  const start = new Date(performed);
  if (Number.isNaN(+start) || start > current) return { ok: false, code: "FUTURE_DATE" };
  // Préserve la fin des anciennes opérations lorsque le booléen operation_completed n'existait pas encore.
  const completed = entry.operation_completed === true ||
    (entry.operation_completed === undefined && !!entry.operation_end_at);
  const end = completed ? new Date(entry.operation_end_at) : null;
  if (completed && (!end || Number.isNaN(+end) || end < start || end > current)) {
    return { ok: false, code: "INVALID_INTERVAL" };
  }
  const at = current.toISOString();
  const previous = {
    description: entry.description, product: entry.product, batch: entry.batch,
    measured_value: entry.measured_value, observation: entry.observation,
    attachment_ref: entry.attachment_ref, operation_start_at: entry.operation_start_at,
    performed_at: entry.performed_at, actual_performed_at: entry.actual_performed_at,
    operation_end_at: entry.operation_end_at, operation_duration_minutes: entry.operation_duration_minutes,
    signatures: {
      realization: { person: entry.realization_signed_by || null, date: entry.realization_signed_at || null },
      structure: { person: entry.verified_by || null, date: entry.verified_at || null },
      qa: { person: entry.verified_by_qa || null, date: entry.verified_by_qa_at || null }
    }
  };
  return {
    ok: true,
    entry: {
      ...entry,
      correction_history: [...(Array.isArray(entry.correction_history) ? entry.correction_history : []), {
        at, by: user.full_name, reason: String(input.reason || entry.rejection_reason || ""), previous
      }],
      description,
      product: String(input.product || "").trim(),
      batch: String(input.batch || "").trim(),
      measured_value: String(input.measured_value || "").trim(),
      observation: String(input.observation || "").trim(),
      attachment_ref: String(input.attachment_ref || "").trim(),
      operation_start_at: start.toISOString(),
      performed_at: start.toISOString(),
      actual_performed_at: start.toISOString(),
      operation_completed: completed,
      operation_end_at: completed ? end.toISOString() : null,
      operation_duration_minutes: completed ? Math.round((end - start) / 60000) : null,
      realization_signed_at: null, realization_signed_by_id: null, realization_signed_by: null,
      verified_at: null, verified_by: null, verified_by_id: null,
      verified_by_qa_at: null, verified_by_qa: null, verified_by_qa_id: null,
      rejected_at: null, rejected_by: null, rejected_stage: null, rejection_reason: null,
      status: OPERATION_STATUSES.DRAFT,
      workflow_stage: WORKFLOW_STAGES.REALIZATION
    }
  };
}
