/**
 * QUALEXA DEVI — Domaine du dossier de déviation (version 1.14).
 *
 * Ce module contient les règles métier pures du dossier de déviation.
 * Il ne dépend ni du navigateur ni du stockage local afin de faciliter
 * les tests et une future intégration avec QUALEXA CORE.
 *
 * IMPORTANT : ces règles constituent un prototype fonctionnel.
 * Elles ne remplacent pas un workflow GxP validé, une habilitation CORE,
 * une signature électronique ou un audit trail réglementaire.
 */

export const DEVIATION_WORKFLOW_VERSION = 1;

export const DEVIATION_STAGES = Object.freeze([
  "À compléter",
  "Qualification AQ",
  "Évaluation du risque",
  "Évaluation d'impact",
  "Confinement",
  "Investigation",
  "Conclusion de l'investigation",
  "Plan d'actions",
  "Vérification d'efficacité",
  "Approbation finale",
  "Clôturée"
]);

const TERMINAL_STATUSES = new Set(["Clôturée", "Annulée"]);

/**
 * Construit un dossier structuré à partir d'un événement déjà enregistré.
 * Les données sources sont copiées : le dossier ne doit pas réécrire
 * silencieusement la déclaration initiale.
 */
export function createDeviationDossier(event, {
  id = globalThis.crypto?.randomUUID?.() ?? `dev-${Date.now()}`,
  number,
  createdAt = new Date().toISOString(),
  origin = "Déclaration directe"
} = {}) {
  if (!event || typeof event !== "object") {
    throw new TypeError("Un événement source est obligatoire.");
  }
  if (!String(event.description ?? "").trim()) {
    throw new Error("La description de l'événement est obligatoire.");
  }
  if (!number) {
    throw new Error("La référence de déviation doit être fournie.");
  }

  return {
    id,
    number,
    eventId: event.id ?? null,
    eventNumber: event.number ?? null,
    origin,
    createdAt,
    updatedAt: createdAt,
    workflowVersion: DEVIATION_WORKFLOW_VERSION,
    stage: "À compléter",
    status: "À compléter",
    description: String(event.description).trim(),
    designation: event.designation ?? event.product ?? "",
    lots: event.lots ?? event.batchNumber ?? "",
    impactedQuantity: event.impactedQuantity ?? "",
    impactedUnit: event.impactedUnit ?? "",
    type: event.type ?? "",
    initialClassification: event.initialClassification ?? "À déterminer",
    finalClassification: event.finalClassification ?? "À déterminer",
    aqAcceptedAt: event.aqAcceptedAt ?? null,
    aqAcceptedBy: event.aqAcceptedBy ?? null,
    affectedElement: event.affectedElement ?? "",
    initialClassification: event.initialClassification ?? "À déterminer",
    companyId: event.companyId ?? "",
    structureId: event.structureId ?? "",
    department: event.department ?? "",
    reporter: event.reporter ?? "",
    observedAt: event.observedAt ?? "",
    product: event.product ?? "",
    dci: event.dci ?? "",
    lots: event.lots ?? "",
    equipment: event.equipment ?? "",
    location: event.location ?? "",
    operation: event.operation ?? "",
    material: event.material ?? "",
    documentReference: event.documentReference ?? "",
    qualification: {
      decision: "À qualifier",
      rationale: "",
      assessedBy: null,
      assessedAt: null
    },
    risk: null,
    riskValidated: false,
    impactAssessment: {
      productQuality: "À déterminer",
      batch: "À déterminer",
      patient: "À déterminer",
      process: "À déterminer",
      equipment: "À déterminer",
      validation: "À déterminer",
      cleaning: "À déterminer",
      microbiology: "À déterminer",
      documentation: "À déterminer",
      dataIntegrity: "À déterminer",
      regulatory: "À déterminer",
      rationale: ""
    },
    containment: [],
    investigations: [],
    causes: [],
    actions: [],
    approvals: [],
    history: [{
      at: createdAt,
      action: "DOSSIER_CREATED",
      actor: "Prototype local",
      details: "Création du dossier à partir de l'événement source."
    }]
  };
}

/**
 * Contrôle les informations minimales du dossier avant une progression.
 * Le résultat est une liste de messages exploitable par l'interface.
 */
export function validateDeviationDossier(dossier) {
  const errors = [];
  if (!dossier?.number) errors.push("Référence de déviation manquante.");
  if (!dossier?.eventId && !dossier?.eventNumber) {
    errors.push("Événement source non renseigné.");
  }
  if (!String(dossier?.description ?? "").trim()) {
    errors.push("Description de la déviation obligatoire.");
  }
  if (!String(dossier?.companyId ?? "").trim()) {
    errors.push("Entreprise obligatoire.");
  }
  if (!String(dossier?.structureId ?? "").trim()) {
    errors.push("Site / structure obligatoire.");
  }
  if (!dossier?.observedAt) errors.push("Date d'observation obligatoire.");
  if (dossier?.status === "Clôturée" && dossier?.stage !== "Clôturée") {
    errors.push("Une déviation clôturée doit être à l'étape Clôturée.");
  }
  return errors;
}

/**
 * Enregistre la qualification AQ sans confondre qualification et clôture.
 * Une décision de non-déviation est conservée dans le dossier et doit suivre
 * son propre circuit d'approbation ; cette fonction ne clôture rien.
 */
export function recordDeviationQualification(dossier, {
  decision,
  rationale,
  actor,
  at = new Date().toISOString()
}) {
  if (!["Déviation", "Non-déviation", "Informations complémentaires requises"].includes(decision)) {
    throw new Error("Décision de qualification invalide.");
  }
  if (!String(rationale ?? "").trim()) {
    throw new Error("La justification AQ est obligatoire.");
  }
  if (!String(actor ?? "").trim()) {
    throw new Error("L'évaluateur AQ doit être identifié.");
  }

  const updated = structuredClone(dossier);
  updated.qualification = { decision, rationale: rationale.trim(), assessedBy: actor, assessedAt: at };
  updated.updatedAt = at;
  updated.stage = decision === "Déviation" ? "Évaluation du risque" : "Qualification AQ";
  updated.status = decision === "Déviation"
    ? "Déviation confirmée"
    : decision === "Non-déviation"
      ? "Non-déviation — approbation requise"
      : "Complément requis";
  updated.history.push({ at, action: "DEVIATION_QUALIFIED", actor, details: decision });
  return updated;
}

/**
 * Met à jour l'évaluation d'impact avec des valeurs contrôlées.
 * « À déterminer » reste distinct de « Aucun impact ».
 */
export function recordImpactAssessment(dossier, assessment, {
  actor,
  at = new Date().toISOString()
} = {}) {
  const allowed = new Set(["Impact identifié", "Aucun impact", "À déterminer", "Non applicable"]);
  const domains = Object.keys(dossier.impactAssessment);
  for (const domain of domains) {
    if (domain === "rationale") continue;
    if (assessment[domain] !== undefined && !allowed.has(assessment[domain])) {
      throw new Error(`Valeur d'impact invalide pour le domaine ${domain}.`);
    }
  }
  if (!String(assessment.rationale ?? "").trim()) {
    throw new Error("La justification de l'évaluation d'impact est obligatoire.");
  }

  const updated = structuredClone(dossier);
  updated.impactAssessment = { ...updated.impactAssessment, ...assessment };
  updated.updatedAt = at;
  updated.stage = "Confinement";
  updated.status = "Impact évalué";
  updated.history.push({
    at,
    action: "IMPACT_ASSESSED",
    actor: actor || "Utilisateur prototype",
    details: "Évaluation d'impact mise à jour."
  });
  return updated;
}

/**
 * Ajoute une mesure de confinement. Une mesure doit être décrite et attribuée.
 * La création de la mesure ne signifie pas qu'elle a été exécutée ou vérifiée.
 */
export function addContainmentMeasure(dossier, measure, {
  at = new Date().toISOString()
} = {}) {
  if (!String(measure?.description ?? "").trim()) {
    throw new Error("La description du confinement est obligatoire.");
  }
  if (!String(measure?.owner ?? "").trim()) {
    throw new Error("Un responsable du confinement est obligatoire.");
  }
  if (!measure?.dueDate) throw new Error("Une échéance de confinement est obligatoire.");

  const updated = structuredClone(dossier);
  const entry = {
    id: measure.id ?? globalThis.crypto?.randomUUID?.() ?? `cnt-${at}`,
    type: measure.type ?? "Autre",
    description: measure.description.trim(),
    owner: measure.owner.trim(),
    dueDate: measure.dueDate,
    status: "À réaliser",
    completedAt: null,
    evidence: [],
    createdAt: at
  };
  updated.containment.push(entry);
  updated.updatedAt = at;
  updated.stage = "Confinement";
  updated.status = "Confinement à réaliser";
  updated.history.push({
    at,
    action: "CONTAINMENT_CREATED",
    actor: measure.owner.trim(),
    details: entry.description
  });
  return updated;
}

/**
 * Applique une transition de workflow autorisée par le modèle fonctionnel.
 * Les étapes ne peuvent pas être sautées et la clôture reste réservée
 * à une approbation finale distincte.
 */
export function moveDeviationStage(dossier, nextStage, {
  actor,
  rationale,
  at = new Date().toISOString()
} = {}) {
  if (TERMINAL_STATUSES.has(dossier.status)) {
    throw new Error("Un dossier clôturé ou annulé ne peut pas progresser.");
  }
  if (nextStage === "Clôturée") {
    throw new Error("La clôture exige une approbation finale distincte.");
  }
  const currentIndex = DEVIATION_STAGES.indexOf(dossier.stage);
  const nextIndex = DEVIATION_STAGES.indexOf(nextStage);
  if (currentIndex < 0 || nextIndex !== currentIndex + 1) {
    throw new Error("Transition invalide : les étapes doivent être suivies dans l'ordre.");
  }
  if (!String(actor ?? "").trim() || !String(rationale ?? "").trim()) {
    throw new Error("L'acteur et la justification de transition sont obligatoires.");
  }

  const updated = structuredClone(dossier);
  updated.stage = nextStage;
  updated.status = nextStage;
  updated.updatedAt = at;
  updated.history.push({ at, action: "WORKFLOW_STAGE_CHANGED", actor, details: rationale.trim() });
  return updated;
}
