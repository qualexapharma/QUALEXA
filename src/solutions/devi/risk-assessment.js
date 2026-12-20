/**
 * QUALEXA DEVI — Évaluation et validation du risque G × O × D.
 *
 * Le module conserve les cotations, les justifications, la version exacte
 * de la grille et une copie de cette grille dans chaque évaluation.
 * Une modification ultérieure de la configuration AQ ne doit donc jamais
 * recalculer rétroactivement une ancienne évaluation.
 *
 * Les seuils fournis par défaut restent des paramètres de démonstration :
 * ils doivent être définis et approuvés par l'Assurance Qualité du site.
 */

const VALID_DIMENSIONS = ["G", "O", "D"];

/** Vérifie la cohérence de la grille avant toute cotation. */
export function validateRiskGrid(grid) {
  const errors = [];
  if (!grid || !Number.isInteger(Number(grid.version))) errors.push("Version de grille invalide.");
  for (const dimension of VALID_DIMENSIONS) {
    const scale = grid?.scales?.[dimension];
    if (!Array.isArray(scale) || scale.length !== 5) {
      errors.push(`L'échelle ${dimension} doit comporter cinq niveaux.`);
      continue;
    }
    const values = scale.map(item => Number(item.value)).sort((a,b)=>a-b);
    if (values.some((value,index)=>value !== index + 1)) {
      errors.push(`Les niveaux de ${dimension} doivent être uniques et numérotés de 1 à 5.`);
    }
    if (scale.some(item => !String(item.label ?? "").trim())) {
      errors.push(`Chaque niveau de ${dimension} doit avoir une description.`);
    }
  }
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
  if (expectedMin !== 126) errors.push("Les seuils NPR doivent couvrir toutes les valeurs de 1 à 125.");
  return errors;
}

/**
 * Calcule le NPR et retourne la grille utilisée, les libellés des niveaux
 * et les justifications. Chaque justification est obligatoire pour éviter
 * une cotation numérique dépourvue de raisonnement documenté.
 */
export function assessRisk(cotations, grid, {
  rationales = {},
  assessedBy,
  at = new Date().toISOString()
} = {}) {
  const gridErrors = validateRiskGrid(grid);
  if (gridErrors.length) throw new Error(gridErrors.join(" "));
  const values = {};
  for (const dimension of VALID_DIMENSIONS) {
    const value = Number(cotations?.[dimension]);
    if (!Number.isInteger(value) || value < 1 || value > 5) {
      throw new Error(`Cotation ${dimension} invalide : choisir un niveau de 1 à 5.`);
    }
    if (!String(rationales?.[dimension] ?? "").trim()) {
      throw new Error(`La justification de la cotation ${dimension} est obligatoire.`);
    }
    values[dimension] = value;
  }
  if (!String(assessedBy ?? "").trim()) {
    throw new Error("L'évaluateur de risque doit être identifié.");
  }

  const npr = values.G * values.O * values.D;
  const threshold = grid.thresholds.find(item => npr >= item.min && npr <= item.max);
  if (!threshold) throw new Error("Le NPR calculé ne correspond à aucun seuil configuré.");

  return {
    ...values,
    npr,
    severity: threshold.severity,
    rationales: Object.fromEntries(VALID_DIMENSIONS.map(key => [key, String(rationales[key]).trim()])),
    labels: Object.fromEntries(VALID_DIMENSIONS.map(key => [
      key, grid.scales[key].find(item => Number(item.value) === values[key]).label
    ])),
    gridVersion: grid.version,
    gridSnapshot: structuredClone(grid),
    assessedBy: assessedBy.trim(),
    assessedAt: at,
    validation: null
  };
}

/**
 * Valide séparément une évaluation déjà enregistrée.
 * La validation ne peut pas être confondue avec la saisie initiale.
 */
export function approveRiskAssessment(dossier, {
  validatedBy,
  comment,
  at = new Date().toISOString()
} = {}) {
  if (!dossier?.riskAssessment) throw new Error("Aucune évaluation de risque à valider.");
  if (dossier.riskValidated) throw new Error("Cette évaluation est déjà validée.");
  if (!String(validatedBy ?? "").trim()) throw new Error("L'approbateur AQ doit être identifié.");
  if (!String(comment ?? "").trim()) throw new Error("Le commentaire de validation est obligatoire.");

  const updated = structuredClone(dossier);
  updated.riskValidated = true;
  updated.riskAssessment.validation = {
    validatedBy: validatedBy.trim(),
    comment: comment.trim(),
    validatedAt: at
  };
  updated.status = "Risque validé — évaluation d'impact à réaliser";
  updated.history ??= [];
  updated.history.push({
    at,
    action: "RISK_ASSESSMENT_APPROVED",
    actor: validatedBy.trim(),
    details: comment.trim()
  });
  updated.updatedAt = at;
  return updated;
}
