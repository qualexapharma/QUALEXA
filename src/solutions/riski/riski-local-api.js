import { validateReviewCompletion } from "./riski-governance.js";
import { calculateNextReviewDate } from "./riski-review.js";

const STORAGE_KEY = "qualexa.qriski.local.v1";

/** Lit les dossiers Q-RISKI locaux et initialise un registre vide si nécessaire. */
function readStore() {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** Persiste le registre local de développement sans appeler Neon ni une API distante. */
function writeStore(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/** Produit un identifiant local unique pour un dossier, un risque, une action ou un événement. */
function makeId(prefix) {
  const id = globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2);
  return prefix + "_" + id;
}

/** Ajoute un événement horodaté à l'historique local du dossier concerné. */
function audit(analysis, type, details = {}) {
  analysis.history = Array.isArray(analysis.history) ? analysis.history : [];
  analysis.history.unshift({ id: makeId("evt"), type, createdAt: new Date().toISOString(), details });
  analysis.updated_at = new Date().toISOString();
}

/** Normalise les champs du formulaire risque vers le schéma persistant local. */
function normalizeRiskInput(value = {}) {
  return { ...value, process_step: value.process_step ?? value.processStep, function_or_element: value.function_or_element ?? value.functionOrElement, existing_prevention: value.existing_prevention ?? value.existingPrevention, existing_detection: value.existing_detection ?? value.existingDetection, severity_rationale: value.severity_rationale ?? value.severityRationale, occurrence_rationale: value.occurrence_rationale ?? value.occurrenceRationale, detectability_rationale: value.detectability_rationale ?? value.detectabilityRationale };
}

/** Normalise les champs d’action vers les noms utilisés par le suivi et les rapports. */
function normalizeActionInput(value = {}) {
  return { ...value, responsible_name: value.responsible_name ?? value.responsibleName, due_date: value.due_date ?? value.dueDate, completion_evidence: value.completion_evidence ?? value.completionEvidence, effectiveness_result: value.effectiveness_result ?? value.effectivenessResult };
}

/** Calcule le NPR à partir des cotations S, O et D validées sur une échelle de 1 à 5. */
function npr(value) {
  return ["severity", "occurrence", "detectability"].reduce((total, key) => total * Number(value[key]), 1);
}

/** Vérifie les champs obligatoires et les bornes de cotation avant toute écriture locale. */
function validateAnalysis(data) {
  for (const key of ["title", "method", "objective", "scope"]) {
    if (!String(data[key] || "").trim()) throw Object.assign(new Error("QRI_REQUIRED_" + key.toUpperCase()), { status: 400 });
  }
  if (!["amdec_simple", "amdec_developpee"].includes(data.method)) throw Object.assign(new Error("QRI_INVALID_METHOD"), { status: 400 });
}

/** Fournit les opérations de gestion Q-RISKI sur le registre du navigateur en mode local. */
export function createLocalRiskiApi() {
  return Object.freeze({
    /** Retourne les analyses locales correspondant aux filtres fournis. */
    async list(filters = {}) {
      const query = String(filters.query || "").toLocaleLowerCase("fr");
      return readStore().filter(item =>
        (!query || [item.title, item.analysis_number, item.process_name].some(value => String(value || "").toLocaleLowerCase("fr").includes(query))) &&
        (!filters.method || item.method === filters.method) &&
        (!filters.status || item.status === filters.status)
      );
    },
    /** Retourne un dossier local et ses risques ou signale un identifiant inconnu. */
    async get(id) {
      const item = readStore().find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      return item;
    },
    /** Retourne l'historique local d'un dossier sous une forme compatible avec l'interface. */
    async history(id, { limit = 50, before = null } = {}) {
      const item = await this.get(id);
      const events = item.history || [];
      const start = before ? Math.max(0, events.findIndex(event => event.id === before) + 1) : 0;
      const items = events.slice(start, start + Math.min(100, limit)).map(event => ({
        id: event.id, label: event.type, createdAt: event.createdAt, actorName: "Utilisateur local",
        entityType: "analysis", entityId: id, reason: event.details?.reason || "",
        changes: event.details?.changes || []
      }));
      return { items, nextBeforeId: start + items.length < events.length ? items.at(-1)?.id : null };
    },
    /** Retourne les réexamens enregistrés localement pour un dossier. */
    async listReviews(id) {
      const item = await this.get(id);
      return item.reviews || [];
    },
    /** Valide et enregistre un réexamen local avec l'identité de l'utilisateur courant. */
    async createReview(id, review) {
      const items = readStore(), item = items.find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      const intervalDays = Number(review.intervalDays);
      if (!Number.isInteger(intervalDays) || intervalDays < 1 || intervalDays > 3650) throw Object.assign(new Error("QRI_REVIEW_INTERVAL_INVALID"), { status: 400 });
      const validation = validateReviewCompletion(item, review, new Date());
      if (!validation.valid) throw Object.assign(new Error(validation.errors[0] || "QRI_REVIEW_INVALID"), { status: 400 });
      const nextReviewAt = calculateNextReviewDate(review.reviewedAt, intervalDays);
      item.reviews ||= [];
      item.next_review_at = nextReviewAt;
      item.review_interval_days = intervalDays;
      item.reviews.unshift({ id: makeId("review"), reviewed_at: review.reviewedAt, reviewer_name: "Utilisateur local", conclusion: review.conclusion, confirmed_item_ids: review.confirmedItemIds, interval_days: intervalDays, next_review_at: nextReviewAt, created_at: new Date().toISOString() });
      audit(item, "Réexamen enregistré");
      writeStore(items);
      return item.reviews[0];
    },
    /** Crée une analyse locale avec sa référence annuelle et son premier événement d'audit. */
    async create(data) {
      validateAnalysis(data);
      const items = readStore(), year = new Date().getFullYear();
      const sequence = items.filter(item => String(item.analysis_number || "").startsWith("QR-" + year + "-")).length + 1;
      const item = { ...data, id: makeId("qri"), analysis_number: "QR-" + year + "-" + String(sequence).padStart(4, "0"), status: "draft", risks: [], reviews: [], history: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() };
      audit(item, "Analyse créée");
      items.unshift(item); writeStore(items);
      return item;
    },
    /** Modifie les métadonnées d'une analyse locale encore en brouillon. */
    async update(id, data) {
      validateAnalysis(data);
      const items = readStore(), item = items.find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      if (item.status !== "draft") throw Object.assign(new Error("QRI_ANALYSIS_NOT_DRAFT"), { status: 409 });
      Object.assign(item, data); audit(item, "Analyse modifiée"); writeStore(items); return item;
    },
    /** Archive un dossier local en conservant sa justification et sa traçabilité. */
    async remove(id, reason) {
      const items = readStore(), item = items.find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      item.status = "archived"; audit(item, "Analyse archivée", { reason }); writeStore(items); return item;
    },
    /** Ajoute un risque et calcule son NPR initial avant de sauvegarder le dossier. */
    async addRisk(id, risk) {
      const items = readStore(), item = items.find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      const scores = ["severity", "occurrence", "detectability"];
      if (scores.some(key => !Number.isInteger(Number(risk[key])) || Number(risk[key]) < 1 || Number(risk[key]) > 5)) throw Object.assign(new Error("QRI_INVALID_SCORE"), { status: 400 });
      const normalized = normalizeRiskInput(risk);
      const record = { ...normalized, id: makeId("risk"), severity: Number(risk.severity), occurrence: Number(risk.occurrence), detectability: Number(risk.detectability), initial_npr: npr(risk), actions: [] };
      item.risks ||= []; item.risks.push(record); audit(item, "Risque ajouté"); writeStore(items); return record;
    },
    /** Met à jour un risque existant dans un dossier local. */
    async updateRisk(id, riskId, risk) {
      const items = readStore(), item = items.find(entry => entry.id === id), record = item?.risks?.find(entry => entry.id === riskId);
      if (!record) throw Object.assign(new Error("QRI_RISK_NOT_FOUND"), { status: 404 });
      Object.assign(record, normalizeRiskInput(risk));
      if (["severity", "occurrence", "detectability"].some(key => risk[key] !== undefined)) {
        for (const key of ["severity", "occurrence", "detectability"]) if (risk[key] !== undefined) {
          if (!Number.isInteger(Number(risk[key])) || Number(risk[key]) < 1 || Number(risk[key]) > 5) throw Object.assign(new Error("QRI_INVALID_SCORE"), { status: 400 });
          record[key] = Number(risk[key]);
        }
        record.initial_npr = npr(record);
      }
      audit(item, "Risque modifié"); writeStore(items); return record;
    },
    /** Ajoute une mesure de maîtrise à un risque local. */
    async addAction(id, riskId, action) {
      const items = readStore(), item = items.find(entry => entry.id === id), risk = item?.risks?.find(entry => entry.id === riskId);
      if (!risk) throw Object.assign(new Error("QRI_RISK_NOT_FOUND"), { status: 404 });
      risk.actions ||= []; const record = { ...normalizeActionInput(action), id: makeId("action"), status: action.status || "to_define" };
      risk.actions.push(record); audit(item, "Action de maîtrise ajoutée"); writeStore(items); return record;
    },
    /** Met à jour le statut, les preuves et les résultats d'efficacité d'une action locale. */
    async updateAction(id, riskId, actionId, action) {
      const items = readStore(), item = items.find(entry => entry.id === id), record = item?.risks?.find(entry => entry.id === riskId)?.actions?.find(entry => entry.id === actionId);
      if (!record) throw Object.assign(new Error("QRI_ACTION_NOT_FOUND"), { status: 404 });
      Object.assign(record, normalizeActionInput(action)); audit(item, "Action de maîtrise actualisée"); writeStore(items); return record;
    },
    /** Enregistre une cotation résiduelle après réalisation ou vérification d'au moins une action. */
    async assessResidual(id, riskId, assessment) {
      const items = readStore(), item = items.find(entry => entry.id === id), risk = item?.risks?.find(entry => entry.id === riskId);
      if (!risk) throw Object.assign(new Error("QRI_RISK_NOT_FOUND"), { status: 404 });
      if (!(risk.actions || []).some(action => ["completed", "verified"].includes(action.status))) throw new Error("QRI_RESIDUAL_REQUIRES_IMPLEMENTED_CONTROL");
      for (const key of ["severity", "occurrence", "detectability"]) if (!Number.isInteger(Number(assessment[key])) || Number(assessment[key]) < 1 || Number(assessment[key]) > 5) throw Object.assign(new Error("QRI_INVALID_SCORE"), { status: 400 });
      const residual = { ...assessment, severity: Number(assessment.severity), occurrence: Number(assessment.occurrence), detectability: Number(assessment.detectability), residual_npr: npr(assessment), assessed_at: new Date().toISOString() };
      risk.residual = residual;
      risk.residual_severity = residual.severity;
      risk.residual_occurrence = residual.occurrence;
      risk.residual_detectability = residual.detectability;
      risk.residual_npr = residual.residual_npr;
      audit(item, "Risque résiduel réévalué"); writeStore(items); return residual;
    },
    /** Applique une transition de statut locale en conservant le commentaire de décision. */
    async transition(id, transition) {
      const items = readStore(), item = items.find(entry => entry.id === id);
      if (!item) throw Object.assign(new Error("QRI_ANALYSIS_NOT_FOUND"), { status: 404 });
      const allowed = { draft: ["in_review"], in_review: ["draft", "approved"], approved: ["closed"] };
      if (!allowed[item.status]?.includes(transition.status)) throw Object.assign(new Error("QRI_INVALID_TRANSITION"), { status: 409 });
      item.status = transition.status; item.workflow_comment = transition.comment || ""; audit(item, "Statut modifié", { reason: transition.comment || "" }); writeStore(items); return item;
    }
  });
}
