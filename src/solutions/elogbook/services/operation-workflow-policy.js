/**
 * Politique pure du workflow des opérations E-Logbook.
 * Les écritures, signatures cryptographiques, horodatages et audits restent
 * de la responsabilité des services d'application et d'infrastructure.
 */
export const OPERATION_STATUSES = Object.freeze({
  DRAFT: "Brouillon",
  RETURNED: "Retourné pour correction",
  STRUCTURE_PENDING: "En attente de vérification structure",
  QA_PENDING: "En attente de vérification AQ",
  VERIFIED: "Opération vérifiée AQ",
  CANCELLED: "Annulé",
  DELETED: "Supprimé logiquement"
});
export const WORKFLOW_STAGES = Object.freeze({
  REALIZATION: "realization",
  STRUCTURE_VERIFICATION: "structure_verification",
  QA_VERIFICATION: "qa_verification",
  CORRECTION: "correction",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  DELETED: "deleted"
});

export function canSignRealization(entry, user, permissions) {
  return !!entry && !!user && ["collaborator", "quality_assurance"].includes(user.role) &&
    !!permissions?.canSeeEntry?.(entry) && entry.declared_by_id === user.id && !entry.realization_signed_at &&
    [OPERATION_STATUSES.DRAFT, OPERATION_STATUSES.RETURNED].includes(entry.status) &&
    entry.workflow_stage === WORKFLOW_STAGES.REALIZATION;
}
// Autorise la vérification Structure uniquement lorsque l'opération attend réellement cette étape.
export function canVerifyStructure(entry, user, permissions) {
  return !!entry && !!user && user.role === "structure_verifier" &&
    entry.status === OPERATION_STATUSES.STRUCTURE_PENDING &&
    entry.workflow_stage === WORKFLOW_STAGES.STRUCTURE_VERIFICATION &&
    !!entry.realization_signed_at && !entry.verified_at &&
    entry.realization_signed_by_id !== user.id &&
    !!permissions?.canVerifyStructure?.(entry);
}
// Autorise la validation AQ uniquement après une vérification Structure tracée et indépendante.
export function canVerifyQA(entry, user, permissions) {
  return !!entry && !!user && user.role === "quality_assurance" &&
    !!permissions?.canSeeEntry?.(entry) &&
    entry.status === OPERATION_STATUSES.QA_PENDING &&
    entry.workflow_stage === WORKFLOW_STAGES.QA_VERIFICATION && !!entry.verified_at &&
    !!entry.verified_by_id && entry.verified_by_id !== user.id &&
    entry.realization_signed_by_id !== user.id && !entry.verification_exempt;
}
// Limite le retour pour correction à l'acteur responsable de l'étape réellement en attente.
// Limite le retour pour correction à l'acteur autorisé et distinct de l'étape qu'il contrôle.
export function canRejectOperation(entry, user, permissions) {
  if (!entry || !user || entry.deleted || entry.status === OPERATION_STATUSES.CANCELLED) return false;
  if (entry.workflow_stage === WORKFLOW_STAGES.REALIZATION) {
    return user.role === "collaborator" && !!permissions?.canSeeEntry?.(entry) &&
      entry.declared_by_id === user.id &&
      entry.status === OPERATION_STATUSES.DRAFT && !entry.realization_signed_at;
  }
  if (entry.workflow_stage === WORKFLOW_STAGES.STRUCTURE_VERIFICATION && entry.status === OPERATION_STATUSES.STRUCTURE_PENDING) {
    return canVerifyStructure(entry, user, permissions);
  }
  if (entry.workflow_stage === WORKFLOW_STAGES.QA_VERIFICATION && entry.status === OPERATION_STATUSES.QA_PENDING) {
    return user.role === "quality_assurance" && !!permissions?.canSeeEntry?.(entry) &&
      !!entry.realization_signed_at && !!entry.realization_signed_by_id &&
      !!entry.verified_at && !!entry.verified_by_id &&
      entry.verified_by_id !== user.id && entry.realization_signed_by_id !== user.id;
  }
  return false;
}
// Réserve la correction au déclarant initial d'une opération effectivement retournée.
export function canCorrectOperation(entry, user) {
  return !!entry && !!user && !entry.deleted &&
    entry.status === OPERATION_STATUSES.RETURNED &&
    entry.workflow_stage === WORKFLOW_STAGES.CORRECTION &&
    entry.declared_by_id === user.id;
}
// Autorise l'annulation au déclarant avant signature, puis réserve l'action à l'AQ après démarrage du circuit.
export function canCancelOperation(entry, user, permissions) {
  if (!entry || !user || entry.deleted || entry.status === OPERATION_STATUSES.CANCELLED ||
      !permissions?.sameCompany?.(entry) || !permissions?.canSeeEntry?.(entry)) return false;
  const realizationStarted = !!entry.realization_signed_at || !!entry.verified_at || !!entry.verified_by_qa_at;
  if (!realizationStarted) return ["collaborator", "quality_assurance"].includes(user.role) && entry.declared_by_id === user.id;
  return user.role === "quality_assurance";
}
/** Les opérations ne sont jamais supprimables ; utiliser l'annulation tracée. */
export function canLogicallyDeleteOperation() { return false; }
export function getOperationActionEligibility(entry, user, permissions) {
  return {
    signRealization: canSignRealization(entry, user, permissions),
    verifyStructure: canVerifyStructure(entry, user, permissions),
    verifyQA: canVerifyQA(entry, user, permissions),
    reject: canRejectOperation(entry, user, permissions),
    correct: canCorrectOperation(entry, user),
    cancel: canCancelOperation(entry, user, permissions),
    logicallyDelete: canLogicallyDeleteOperation(entry, user)
  };
}
