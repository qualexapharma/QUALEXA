/**
 * Règles de séparation des tâches du workflow de signature E-Logbook.
 * Fonctions de décision pures, sans écriture de données ni affichage.
 */
export function canSignRealization(entry, user) {
  return !!entry && !!user && !entry.realization_signed_at &&
    entry.workflow_stage === "realization" && entry.created_by_id === user.id;
}

export function canSignStructureVerification(entry, user, permissions) {
  return !!entry && !!user && user.role === "structure_verifier" &&
    permissions.canVerifyStructure(entry);
}

export function canSignQAVerification(entry, user, permissions) {
  return !!entry && !!user && user.role === "quality_assurance" &&
    permissions.canSeeEntry(entry) && !!entry.verified_at && !entry.verified_by_qa_at &&
    entry.realization_signed_by_id !== user.id && entry.verified_by_id !== user.id &&
    !entry.verification_exempt;
}

/** Retourne les motifs de blocage, utiles pour les tests et les messages UI. */
export function getSignatureEligibility(entry, user, permissions) {
  if (!entry || !user) return { allowed: false, stage: null, reason: "Utilisateur ou opération absent." };
  if (entry.verification_exempt) return { allowed: false, stage: null, reason: "Vérification exemptée." };
  if (entry.status === "Annulé" || entry.deleted) return { allowed: false, stage: null, reason: "Opération annulée ou supprimée logiquement." };
  if (canSignRealization(entry, user)) return { allowed: true, stage: "realization", reason: "" };
  if (canSignStructureVerification(entry, user, permissions)) return { allowed: true, stage: "structure_verification", reason: "" };
  if (canSignQAVerification(entry, user, permissions)) return { allowed: true, stage: "qa_verification", reason: "" };
  return { allowed: false, stage: null, reason: "Les conditions du niveau de signature ne sont pas réunies." };
}
