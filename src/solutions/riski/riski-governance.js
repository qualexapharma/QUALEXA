/**
 * Construit une liste de contrôle de réexamen à partir des risques et actions d'une analyse.
 * Chaque élément identifie une vérification à confirmer par le réviseur; aucune donnée n'est modifiée.
 */
export function buildReviewChecklist(analysis = {}) {
  const risks = Array.isArray(analysis.risks) ? analysis.risks : [];
  const items = [
    { id: "scope", label: "Confirmer que l'objectif, le périmètre et le processus restent représentatifs.", required: true },
    { id: "references", label: "Vérifier l'actualité des documents et références applicables.", required: true }
  ];
  for (const risk of risks) {
    const riskId = String(risk.id || "");
    items.push(
      { id: "risk:" + riskId + ":causes-effects", riskId, label: "Revoir les causes, effets et mesures existantes du risque : " + String(risk.failure_mode || "Risque sans intitulé"), required: true },
      { id: "risk:" + riskId + ":scores", riskId, label: "Confirmer la pertinence des cotations initiales S/O/D.", required: true }
    );
    for (const action of Array.isArray(risk.actions) ? risk.actions : []) {
      items.push({
        id: "action:" + String(action.id || ""),
        riskId,
        actionId: String(action.id || ""),
        label: "Vérifier l'état, les preuves et l'efficacité de l'action : " + String(action.description || "Action sans description"),
        required: true
      });
    }
    if (analysis.method === "amdec_developpee") {
      items.push({ id: "risk:" + riskId + ":residual", riskId, label: "Confirmer ou réévaluer le risque résiduel avec justification.", required: true });
    }
  }
  return Object.freeze(items.map(item => Object.freeze(item)));
}

/**
 * Vérifie qu'un réexamen couvre tous les éléments obligatoires de sa liste de contrôle.
 * Les identifiants confirmés sont comparés à la liste générée pour éviter les validations partielles.
 */
export function validateReviewCompletion(analysis = {}, review = {}, referenceDate = new Date()) {
  const checklist = buildReviewChecklist(analysis);
  const confirmed = new Set(Array.isArray(review.confirmedItemIds) ? review.confirmedItemIds.map(String) : []);
  const missingItems = checklist.filter(item => item.required && !confirmed.has(item.id)).map(item => item.id);
  const conclusion = String(review.conclusion || "").trim();
  const errors = [];
  if (!conclusion) errors.push("QRI_REVIEW_CONCLUSION_REQUIRED");
  if (missingItems.length) errors.push("QRI_REVIEW_CHECKLIST_INCOMPLETE");
  const reviewedAt = new Date(review.reviewedAt || "");
  const reference = new Date(referenceDate);
  if (Number.isNaN(reviewedAt.getTime()) || Number.isNaN(reference.getTime()) || reviewedAt.getTime() > reference.getTime()) errors.push("QRI_REVIEW_DATE_INVALID");
  return Object.freeze({ valid: errors.length === 0, errors, missingItems, checklistCount: checklist.length });
}

/**
 * Prépare une vue de suivi des actions avec état d'échéance calculé à la date de référence.
 * Le tri place les actions en retard en premier, puis les échéances proches et les NPR initiaux élevés.
 */
export function buildActionFollowUp(analyses = [], referenceDate = new Date()) {
  const reference = new Date(referenceDate);
  if (Number.isNaN(reference.getTime())) throw new RangeError("QRI_REVIEW_DATE_INVALID");
  const referenceDay = Date.UTC(reference.getUTCFullYear(), reference.getUTCMonth(), reference.getUTCDate());
  const result = [];
  for (const analysis of Array.isArray(analyses) ? analyses : []) {
    for (const risk of Array.isArray(analysis?.risks) ? analysis.risks : []) {
      for (const action of Array.isArray(risk?.actions) ? risk.actions : []) {
        const terminal = ["completed", "verified", "cancelled"].includes(action.status);
        const due = action.due_date ? new Date(action.due_date) : null;
        if (due && Number.isNaN(due.getTime())) throw new RangeError("QRI_ACTION_DUE_DATE_INVALID");
        const daysRemaining = due ? Math.round((Date.UTC(due.getUTCFullYear(), due.getUTCMonth(), due.getUTCDate()) - referenceDay) / 86400000) : null;
        const dueState = terminal ? "not_applicable" : daysRemaining === null ? "no_due_date" : daysRemaining < 0 ? "overdue" : daysRemaining === 0 ? "due_today" : daysRemaining <= 7 ? "due_soon" : "scheduled";
        result.push({
          analysisId: String(analysis.id || ""),
          analysisNumber: String(analysis.analysis_number || ""),
          analysisTitle: String(analysis.title || ""),
          riskId: String(risk.id || ""),
          failureMode: String(risk.failure_mode || ""),
          initialNpr: Number(risk.initial_npr) || 0,
          actionId: String(action.id || ""),
          description: String(action.description || ""),
          responsible: String(action.responsible_name || ""),
          status: String(action.status || "unknown"),
          dueDate: due ? due.toISOString() : null,
          daysRemaining,
          dueState
        });
      }
    }
  }
  const priority = { overdue: 0, due_today: 1, due_soon: 2, no_due_date: 3, scheduled: 4, not_applicable: 5 };
  return result.sort((a, b) => priority[a.dueState] - priority[b.dueState] || a.daysRemaining - b.daysRemaining || b.initialNpr - a.initialNpr);
}
