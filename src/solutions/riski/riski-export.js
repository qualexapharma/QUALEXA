const COLUMNS = [
  "Référence analyse", "Titre", "Méthode", "Processus", "Statut", "Objectif", "Périmètre",
  "ID risque", "Mode de défaillance", "Causes", "Effets", "S", "O", "D", "NPR initial",
  "NPR résiduel", "ID action", "Action", "Responsable", "Échéance", "Statut action",
  "Dernier réexamen", "Prochain réexamen", "Conclusion réexamen"
];

/** Protège une cellule CSV contre les séparateurs, guillemets et retours à la ligne. */
function csvCell(value) {
  const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
  return '"' + text.replace(/"/g, '""') + '"';
}

/** Transforme les analyses, risques, actions et réexamens chargés en lignes CSV homogènes. */
export function exportRiskPortfolioCsv(analyses = []) {
  const rows = [COLUMNS.map(csvCell).join(",")];
  for (const analysis of Array.isArray(analyses) ? analyses : []) {
    const risks = Array.isArray(analysis.risks) && analysis.risks.length ? analysis.risks : [null];
    const latestReview = Array.isArray(analysis.reviews) ? analysis.reviews[0] : null;
    for (const risk of risks) {
      const actions = Array.isArray(risk?.actions) && risk.actions.length ? risk.actions : [null];
      for (const action of actions) {
        rows.push([
          analysis.analysis_number, analysis.title, analysis.method, analysis.process_name, analysis.status,
          analysis.objective, analysis.scope, risk?.id, risk?.failure_mode, risk?.causes, risk?.effects,
          risk?.severity, risk?.occurrence, risk?.detectability, risk?.initial_npr, risk?.residual_npr,
          action?.id, action?.description, action?.responsible_name, action?.due_date, action?.status,
          latestReview?.reviewed_at, analysis.next_review_at || latestReview?.next_review_at,
          latestReview?.conclusion
        ].map(csvCell).join(","));
      }
    }
  }
  return "\uFEFF" + rows.join("\r\n");
}
