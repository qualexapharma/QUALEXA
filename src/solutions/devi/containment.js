/**
 * QUALEXA DEVI — Mesures de confinement (version 1.17).
 *
 * Le confinement vise à limiter immédiatement l'étendue et les conséquences
 * potentielles d'un événement. Création, exécution et vérification sont
 * trois états distincts. Une mesure terminée n'est pas réputée vérifiée.
 */

export const CONTAINMENT_TYPES = Object.freeze([
  "Mise en quarantaine / identification",
  "Arrêt ou suspension d'une opération",
  "Blocage d'un lot / d'un équipement",
  "Sécurisation d'une zone ou d'un matériel",
  "Information / alerte des fonctions concernées",
  "Contrôle ou échantillonnage complémentaire",
  "Protection des données / documents",
  "Autre"
]);

export const CONTAINMENT_STATUSES = Object.freeze([
  "À réaliser",
  "En cours",
  "Réalisée — vérification requise",
  "Vérifiée",
  "Rejetée"
]);

const isoDate = value => /^\d{4}-\d{2}-\d{2}$/.test(String(value ?? ""));

/** Ajoute une mesure sans la considérer comme exécutée. */
export function addContainmentMeasure(dossier, measure, {
  actor,
  at = new Date().toISOString()
} = {}) {
  if (!dossier || typeof dossier !== "object") throw new Error("Dossier de déviation obligatoire.");
  if (!CONTAINMENT_TYPES.includes(measure?.type)) throw new Error("Type de confinement invalide.");
  if (!String(measure?.description ?? "").trim()) throw new Error("La description du confinement est obligatoire.");
  if (!String(measure?.owner ?? "").trim()) throw new Error("Un responsable du confinement est obligatoire.");
  if (!isoDate(measure?.dueDate)) throw new Error("Une échéance de confinement valide est obligatoire.");
  if (!String(actor ?? "").trim()) throw new Error("L'auteur de la mesure doit être identifié.");

  const updated = structuredClone(dossier);
  updated.containment ??= [];
  const entry = {
    id: measure.id ?? globalThis.crypto?.randomUUID?.() ?? `cnt-${Date.now()}`,
    type: measure.type,
    description: measure.description.trim(),
    owner: measure.owner.trim(),
    dueDate: measure.dueDate,
    status: "À réaliser",
    createdBy: actor.trim(),
    createdAt: at,
    startedAt: null,
    completedAt: null,
    completedBy: null,
    completionComment: "",
    evidence: [],
    verification: null
  };
  updated.containment.push(entry);
  updated.updatedAt = at;
  updated.stage = "Confinement";
  updated.status = "Confinement à réaliser";
  updated.history ??= [];
  updated.history.push({at,action:"CONTAINMENT_CREATED",actor:actor.trim(),details:entry.description});
  return updated;
}

/** Change l'état d'exécution avec les informations minimales associées. */
export function updateContainmentMeasure(dossier, measureId, {
  status,
  actor,
  comment = "",
  evidence = [],
  at = new Date().toISOString()
} = {}) {
  if (!CONTAINMENT_STATUSES.includes(status)) throw new Error("Statut de confinement invalide.");
  if (!String(actor ?? "").trim()) throw new Error("L'acteur doit être identifié.");
  const updated = structuredClone(dossier);
  const measure = updated.containment?.find(item => item.id === measureId);
  if (!measure) throw new Error("Mesure de confinement introuvable.");
  if (measure.status === "Vérifiée" || measure.status === "Rejetée") {
    throw new Error("Une mesure vérifiée ou rejetée ne peut plus être modifiée.");
  }
  if (status === "En cours") {
    if (measure.status !== "À réaliser") throw new Error("Seule une mesure à réaliser peut passer en cours.");
    measure.startedAt = at;
  }
  if (status === "Réalisée — vérification requise") {
    if (!String(comment).trim()) throw new Error("Le compte rendu d'exécution est obligatoire.");
    if (!Array.isArray(evidence)) throw new Error("Les preuves d'exécution doivent être une liste.");
    measure.completedAt = at;
    measure.completedBy = actor.trim();
    measure.completionComment = comment.trim();
    measure.evidence = structuredClone(evidence);
  }
  if (status === "Rejetée" && !String(comment).trim()) {
    throw new Error("La justification du rejet est obligatoire.");
  }
  measure.status = status;
  if (status === "Rejetée") measure.rejectionReason = comment.trim();
  updated.updatedAt = at;
  updated.history.push({at,action:"CONTAINMENT_STATUS_CHANGED",actor:actor.trim(),details:`${measure.id}: ${status}`});
  return updated;
}

/** Vérification AQ indépendante après exécution de la mesure. */
export function verifyContainmentMeasure(dossier, measureId, {
  verifiedBy,
  decision,
  comment,
  at = new Date().toISOString()
} = {}) {
  if (!String(verifiedBy ?? "").trim()) throw new Error("Le vérificateur AQ doit être identifié.");
  if (!["Efficace", "Inefficace"].includes(decision)) throw new Error("Décision de vérification invalide.");
  if (!String(comment ?? "").trim()) throw new Error("Le commentaire de vérification est obligatoire.");
  const updated = structuredClone(dossier);
  const measure = updated.containment?.find(item => item.id === measureId);
  if (!measure) throw new Error("Mesure de confinement introuvable.");
  if (measure.status !== "Réalisée — vérification requise") {
    throw new Error("La mesure doit être réalisée avant sa vérification.");
  }
  measure.verification = {verifiedBy:verifiedBy.trim(),decision,comment:comment.trim(),verifiedAt:at};
  measure.status = decision === "Efficace" ? "Vérifiée" : "Rejetée";
  if (decision === "Inefficace") measure.rejectionReason = comment.trim();
  updated.updatedAt = at;
  updated.history.push({at,action:"CONTAINMENT_VERIFIED",actor:verifiedBy.trim(),details:`${measure.id}: ${decision} — ${comment.trim()}`});
  return updated;
}
