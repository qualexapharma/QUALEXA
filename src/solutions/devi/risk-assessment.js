/**
 * QUALEXA DEVI — Évaluation G × O × D avec échelles configurables.
 * Chaque évaluation conserve le snapshot de la grille utilisée.
 */
const DIMENSIONS = ["G", "O", "D"];
export function validateRiskGrid(grid) {
  const errors = [];
  if (!grid || !Number.isInteger(Number(grid.version))) errors.push("Version de grille invalide.");
  for (const dimension of DIMENSIONS) {
    const scale = grid?.scales?.[dimension];
    if (!Array.isArray(scale) || scale.length < 2 || scale.length > 10) {
      errors.push("L'échelle " + dimension + " doit comporter entre deux et dix niveaux.");
      continue;
    }
    const values = scale.map(item => Number(item.value)).sort((a,b)=>a-b);
    if (values.some((value,index)=>value !== index + 1)) errors.push("Les niveaux de " + dimension + " doivent être uniques et continus à partir de 1.");
    if (scale.some(item => !String(item.label ?? "").trim())) errors.push("Chaque niveau de " + dimension + " doit avoir un libellé.");
  }
  const maxNpr = DIMENSIONS.reduce((product, dimension) =>
    product * Math.max(0, ...(grid?.scales?.[dimension] || []).map(item => Number(item.value) || 0)), 1);
  const thresholds = [...(grid?.thresholds ?? [])].sort((a,b)=>Number(a.min)-Number(b.min));
  if (thresholds.length !== 3) errors.push("Trois classes de criticité sont requises.");
  let expectedMin = 1;
  for (const threshold of thresholds) {
    const min = Number(threshold.min), max = Number(threshold.max);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min !== expectedMin || max < min) {
      errors.push("Les seuils NPR doivent être entiers, continus et sans chevauchement.");
      break;
    }
    if (!String(threshold.severity ?? "").trim()) errors.push("Chaque seuil doit avoir une classe de criticité.");
    expectedMin = max + 1;
  }
  if (expectedMin !== maxNpr + 1) errors.push("Les seuils NPR doivent couvrir toutes les valeurs de 1 à " + maxNpr + ".");
  return errors;
}
export function assessRisk(cotations, grid, {rationales = {}, assessedBy, at = new Date().toISOString()} = {}) {
  const errors = validateRiskGrid(grid);
  if (errors.length) throw new Error(errors.join(" "));
  const values = {};
  for (const dimension of DIMENSIONS) {
    const value = Number(cotations?.[dimension]);
    if (!Number.isInteger(value) || !grid.scales[dimension].some(item => Number(item.value) === value)) {
      throw new Error("Cotation " + dimension + " invalide : choisir un niveau configuré.");
    }
    if (!String(rationales?.[dimension] ?? "").trim()) throw new Error("La justification de la cotation " + dimension + " est obligatoire.");
    values[dimension] = value;
  }
  if (!String(assessedBy ?? "").trim()) throw new Error("L'évaluateur de risque doit être identifié.");
  const npr = values.G * values.O * values.D;
  const threshold = grid.thresholds.find(item => npr >= item.min && npr <= item.max);
  if (!threshold) throw new Error("Le NPR calculé ne correspond à aucun seuil configuré.");
  return {
    ...values, npr, severity: threshold.severity,
    rationales: Object.fromEntries(DIMENSIONS.map(key => [key, String(rationales[key]).trim()])),
    labels: Object.fromEntries(DIMENSIONS.map(key => [key, grid.scales[key].find(item => Number(item.value) === values[key]).label])),
    gridVersion: grid.version, gridSnapshot: structuredClone(grid), assessedBy: assessedBy.trim(), assessedAt: at, validation: null
  };
}
export function approveRiskAssessment(dossier, {validatedBy, comment, at = new Date().toISOString()} = {}) {
  if (!dossier?.riskAssessment) throw new Error("Aucune évaluation de risque à valider.");
  if (dossier.riskValidated) throw new Error("Cette évaluation est déjà validée.");
  if (!String(validatedBy ?? "").trim()) throw new Error("L'approbateur AQ doit être identifié.");
  if (!String(comment ?? "").trim()) throw new Error("Le commentaire de validation est obligatoire.");
  const updated = structuredClone(dossier);
  updated.riskValidated = true;
  updated.riskAssessment.validation = {validatedBy: validatedBy.trim(), comment: comment.trim(), validatedAt: at};
  updated.status = "Risque validé — évaluation d'impact à réaliser";
  updated.history ??= [];
  updated.history.push({at, action:"RISK_ASSESSMENT_APPROVED", actor:validatedBy.trim(), details:comment.trim()});
  updated.updatedAt = at;
  return updated;
}
