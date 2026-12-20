/**
 * QUALEXA DEVI — Évaluation d'impact (version 1.16).
 *
 * Chaque domaine reçoit une conclusion explicite. "À déterminer" n'est
 * jamais assimilé à "Aucun impact" ou à "Non applicable".
 * Le module ne prend aucune décision automatique de libération de lot.
 */

export const IMPACT_STATUSES = Object.freeze([
  "Impact identifié",
  "Aucun impact",
  "À déterminer",
  "Non applicable"
]);

export const IMPACT_DOMAINS = Object.freeze([
  { id: "productQuality", label: "Qualité du produit" },
  { id: "batch", label: "Lot(s) / produit(s) concerné(s)" },
  { id: "patient", label: "Patient / utilisateur" },
  { id: "process", label: "Procédé et paramètres critiques" },
  { id: "equipment", label: "Équipement / état qualifié" },
  { id: "processValidation", label: "Validation du procédé" },
  { id: "cleaningValidation", label: "Validation du nettoyage / contamination croisée" },
  { id: "microbiology", label: "Microbiologie" },
  { id: "gmpDocumentation", label: "Documentation / BPF" },
  { id: "dataIntegrity", label: "Intégrité des données" },
  { id: "regulatory", label: "Exigences réglementaires" }
]);

const ALLOWED_DISPOSITIONS = Object.freeze([
  "Mise en quarantaine / blocage",
  "Contrôles ou analyses complémentaires",
  "Libération après décision AQ autorisée",
  "Retraitement / reprise si autorisé",
  "Rejet",
  "Autre"
]);

/** Vérifie et normalise une évaluation d'impact complète. */
export function assessImpact(entries, {
  assessedBy,
  rationale,
  lotDispositions = [],
  at = new Date().toISOString()
} = {}) {
  if (!String(assessedBy ?? "").trim()) {
    throw new Error("L'évaluateur AQ de l'impact doit être identifié.");
  }
  if (!String(rationale ?? "").trim()) {
    throw new Error("La conclusion générale de l'évaluation d'impact est obligatoire.");
  }

  const normalized = {};
  for (const domain of IMPACT_DOMAINS) {
    const entry = entries?.[domain.id];
    if (!IMPACT_STATUSES.includes(entry?.status)) {
      throw new Error(`Le statut d'impact du domaine « ${domain.label} » est obligatoire.`);
    }
    const comment = String(entry.comment ?? "").trim();
    if (entry.status === "Impact identifié" && !comment) {
      throw new Error(`Décris l'impact identifié pour « ${domain.label} ».`);
    }
    if (entry.status === "À déterminer" && !comment) {
      throw new Error(`Précise les informations manquantes pour « ${domain.label} ».`);
    }
    if (entry.status === "Non applicable" && !comment) {
      throw new Error(`Justifie pourquoi « ${domain.label} » est non applicable.`);
    }
    normalized[domain.id] = { status: entry.status, comment };
  }

  const dispositions = lotDispositions.map(item => {
    const type = String(item.type ?? "").trim();
    if (!ALLOWED_DISPOSITIONS.includes(type)) {
      throw new Error("Une décision de disposition de lot n'est pas reconnue.");
    }
    if (!String(item.lots ?? "").trim() || !String(item.rationale ?? "").trim()) {
      throw new Error("Chaque disposition doit préciser les lots concernés et sa justification.");
    }
    return { type, lots: item.lots.trim(), rationale: item.rationale.trim() };
  });

  return {
    domains: normalized,
    rationale: rationale.trim(),
    assessedBy: assessedBy.trim(),
    assessedAt: at,
    lotDispositions: dispositions,
    approval: null
  };
}

/** Approbation distincte de la saisie de l'évaluation. */
export function approveImpactAssessment(dossier, {
  approvedBy,
  comment,
  at = new Date().toISOString()
} = {}) {
  if (!dossier?.impactAssessment) throw new Error("Aucune évaluation d'impact à approuver.");
  if (dossier.impactAssessment.approval) throw new Error("Cette évaluation d'impact est déjà approuvée.");
  if (!String(approvedBy ?? "").trim()) throw new Error("L'approbateur AQ doit être identifié.");
  if (!String(comment ?? "").trim()) throw new Error("Le commentaire d'approbation est obligatoire.");

  const updated = structuredClone(dossier);
  updated.impactAssessment.approval = {
    approvedBy: approvedBy.trim(),
    comment: comment.trim(),
    approvedAt: at
  };
  updated.history ??= [];
  updated.history.push({
    at, action: "IMPACT_ASSESSMENT_APPROVED",
    actor: approvedBy.trim(), details: comment.trim()
  });
  updated.updatedAt = at;
  updated.status = "Impact évalué — approbation AQ effectuée";
  return updated;
}
