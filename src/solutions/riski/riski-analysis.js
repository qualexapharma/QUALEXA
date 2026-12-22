const METHODS = new Set(["amdec_simple","amdec_developpee"]);
// Supprime les espaces inutiles d'une valeur textuelle de dossier.
const clean = value => String(value ?? "").trim();
// Contrôle les champs requis et la méthode autorisée pour créer ou modifier un dossier.
export function validateAnalysisInput(input = {}) {
  const errors = {};
  if (!clean(input.title)) errors.title = "Le titre est obligatoire.";
  if (!METHODS.has(input.method)) errors.method = "Sélectionne une méthode AMDEC valide.";
  if (!clean(input.objective)) errors.objective = "L'objectif est obligatoire.";
  if (!clean(input.scope)) errors.scope = "Le périmètre est obligatoire.";
  return { valid: Object.keys(errors).length === 0, errors };
}
// Valide et normalise les champs d'un dossier avant transmission au repository.
export function normalizeAnalysisInput(input = {}) {
  const validation = validateAnalysisInput(input);
  if (!validation.valid) throw Object.assign(new Error("QRI_ANALYSIS_INVALID"), { errors: validation.errors });
  return {
    title: clean(input.title), method: input.method, objective: clean(input.objective),
    scope: clean(input.scope), processName: clean(input.processName), department: clean(input.department),
    structureId: clean(input.structureId) || null,
    team: Array.isArray(input.team) ? input.team.map(clean).filter(Boolean) : [],
    referenceDocuments: Array.isArray(input.referenceDocuments) ? input.referenceDocuments.map(clean).filter(Boolean) : []
  };
}
// Construit une référence d'analyse unique au format QR-AAAA-NNNN.
export function nextAnalysisNumber(year, sequence) {
  const y = Number(year), n = Number(sequence);
  if (!Number.isInteger(y) || y < 2000 || y > 9999 || !Number.isInteger(n) || n < 1) throw new RangeError("QRI_ANALYSIS_NUMBER_INVALID");
  return `QR-${y}-${String(n).padStart(4,"0")}`;
}
export const ANALYSIS_STATUSES = Object.freeze(["draft","in_review","approved","closed","archived"]);
export const ANALYSIS_METHODS = Object.freeze(["amdec_simple","amdec_developpee"]);
