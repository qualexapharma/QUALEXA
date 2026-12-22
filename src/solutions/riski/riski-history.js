/**
 * Traduit les événements d'audit Q-RISKI en libellés lisibles sans exposer les instantanés bruts.
 * Les événements inconnus restent visibles avec leur code technique pour préserver la traçabilité.
 */
const EVENT_LABELS = Object.freeze({
  ANALYSIS_CREATED: "Création de l'analyse",
  ANALYSIS_UPDATED: "Modification de l'analyse",
  ANALYSIS_STATUS_CHANGED: "Changement de statut",
  ANALYSIS_ARCHIVED: "Archivage de l'analyse",
  RISK_CREATED: "Ajout d'un risque",
  CONTROL_ACTION_CREATED: "Création d'une action",
  CONTROL_ACTION_UPDATED: "Mise à jour d'une action",
  RESIDUAL_RISK_ASSESSED: "Évaluation du risque résiduel"
});

/**
 * Normalise un événement d'audit pour son affichage dans l'historique.
 * Les données avant/après brutes ne sont jamais renvoyées au navigateur.
 */
export function normalizeAuditEvent(event = {}) {
  const id = Number(event.id);
  const createdAt = new Date(event.created_at);
  return Object.freeze({
    id: Number.isSafeInteger(id) && id > 0 ? id : null,
    eventType: String(event.event_type || "UNKNOWN_EVENT"),
    label: EVENT_LABELS[event.event_type] || String(event.event_type || "Événement inconnu"),
    entityType: String(event.entity_type || "unknown"),
    entityId: String(event.entity_id || ""),
    actorName: String(event.actor_name || "Utilisateur non disponible"),
    reason: String(event.reason || ""),
    createdAt: Number.isNaN(createdAt.getTime()) ? null : createdAt.toISOString()
  });
}

/**
 * Construit un résumé des champs métier modifiés à partir des instantanés d'audit.
 * Seuls les champs explicitement autorisés sont exposés et les valeurs longues sont tronquées.
 */
export function summarizeAuditChanges(event = {}) {
  const allowed = ["title", "objective", "scope", "process_name", "department", "method", "status", "severity", "occurrence", "detectability", "residual_severity", "residual_occurrence", "residual_detectability", "description", "due_date"];
  const before = event.before_data && typeof event.before_data === "object" ? event.before_data : {};
  const after = event.after_data && typeof event.after_data === "object" ? event.after_data : {};
  return allowed.filter(key => Object.hasOwn(before, key) || Object.hasOwn(after, key)).flatMap(key => {
    const oldValue = before[key] ?? null;
    const newValue = after[key] ?? null;
    if (JSON.stringify(oldValue) === JSON.stringify(newValue)) return [];
    // Formate une valeur d’audit en texte court et lisible sans injecter de HTML.\n    const display = value => value === null ? "—" : String(value).slice(0, 240);
    return [{ field: key, before: display(oldValue), after: display(newValue) }];
  });
}

/**
 * Valide les paramètres de pagination de l'historique et retourne les valeurs bornées.
 * La pagination utilise l'identifiant monotone BIGSERIAL comme curseur anti-duplication.
 */
export function normalizeHistoryPage({ limit = 50, beforeId = null } = {}) {
  const parsedLimit = Number(limit);
  const parsedBefore = beforeId === null || beforeId === "" ? null : Number(beforeId);
  if (!Number.isInteger(parsedLimit) || parsedLimit < 1) throw new RangeError("QRI_HISTORY_LIMIT_INVALID");
  if (parsedBefore !== null && (!Number.isSafeInteger(parsedBefore) || parsedBefore < 1)) throw new RangeError("QRI_HISTORY_CURSOR_INVALID");
  return Object.freeze({ limit: Math.min(parsedLimit, 100), beforeId: parsedBefore });
}
