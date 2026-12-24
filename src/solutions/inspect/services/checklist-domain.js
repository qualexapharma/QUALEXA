/**
 * Q-INSPECT — règles métier indépendantes de l'interface et du stockage.
 *
 * Ce fichier définit les structures communes aux audits et inspections.
 * Il ne réalise aucune écriture en base et ne prétend pas fournir une
 * numérotation transactionnelle : le service de persistance devra réserver
 * le prochain numéro côté serveur avant toute création officielle.
 */

export const INSPECT_TYPES = Object.freeze({ AUDIT: "AUDIT", INSPECTION: "INSPECTION" });
export const CHECKLIST_MODES = Object.freeze({ STANDARD: "STANDARD", FREE: "FREE" });

const TYPE_PREFIXES = Object.freeze({ AUDIT: "AUD", INSPECTION: "INS" });

/**
 * Vérifie et normalise le type d'activité pour éviter les références ambiguës.
 * @param {string} type - Type attendu : AUDIT ou INSPECTION.
 * @returns {string} Type normalisé.
 */
export function normalizeInspectType(type) {
  const normalized = String(type || "").trim().toUpperCase();
  if (!Object.values(INSPECT_TYPES).includes(normalized)) throw new TypeError("Le type doit être AUDIT ou INSPECTION.");
  return normalized;
}

/**
 * Nettoie une colonne personnalisée sans modifier l'ordre choisi par l'auteur.
 * @param {object} column - Définition d'une colonne.
 * @param {number} index - Position de la colonne dans le modèle.
 * @returns {{id:string,title:string,required:boolean}} Colonne normalisée.
 */
function normalizeColumn(column, index) {
  const title = String(column?.title ?? column?.label ?? "").trim();
  if (!title) throw new TypeError(`Le titre de la colonne ${index + 1} est obligatoire.`);
  return { id: String(column?.id || `col-${index + 1}`).trim(), title, required: column?.required !== false };
}

/**
 * Normalise un point de contrôle et ses valeurs initiales.
 * @param {object} item - Point de contrôle fourni par l'utilisateur.
 * @param {number} index - Position du point dans son chapitre.
 * @returns {object} Point de contrôle normalisé.
 */
function normalizeItem(item, index) {
  const label = String(item?.label ?? item?.title ?? item?.text ?? "").trim();
  if (!label) throw new TypeError(`Le point de contrôle ${index + 1} est obligatoire.`);
  return { id: String(item?.id || `item-${index + 1}`).trim(), label, helpText: String(item?.helpText || "").trim() };
}

/**
 * Normalise un chapitre. Les chapitres sont des subdivisions du même tableau :
 * ils ne possèdent volontairement aucune définition de colonnes propre.
 * @param {object} chapter - Chapitre à normaliser.
 * @param {number} index - Position du chapitre.
 * @returns {object} Chapitre normalisé avec ses points de contrôle.
 */
function normalizeChapter(chapter, index) {
  const title = String(chapter?.title ?? chapter?.name ?? "").trim();
  if (!title) throw new TypeError(`Le titre du chapitre ${index + 1} est obligatoire.`);
  const items = Array.isArray(chapter?.items) ? chapter.items : [];
  return { id: String(chapter?.id || `chapter-${index + 1}`).trim(), title, items: items.map(normalizeItem) };
}

/**
 * Construit une définition de modèle Standard ou Free.
 * Le mode Standard exige des colonnes et chapitres définis par l'administrateur.
 * Le mode Free autorise l'auteur à définir ses propres colonnes et chapitres.
 * @param {object} input - Données du modèle.
 * @returns {object} Modèle prêt à être versionné et enregistré.
 */
export function createChecklistTemplate(input = {}) {
  const type = normalizeInspectType(input.type);
  const mode = String(input.mode || "").trim().toUpperCase();
  if (!Object.values(CHECKLIST_MODES).includes(mode)) throw new TypeError("Le mode doit être STANDARD ou FREE.");
  const columns = Array.isArray(input.columns) ? input.columns.map(normalizeColumn) : [];
  const chapters = Array.isArray(input.chapters) ? input.chapters.map(normalizeChapter) : [];
  if (columns.length === 0) throw new TypeError("Une check-list doit contenir au moins une colonne.");
  if (chapters.length === 0) throw new TypeError("Une check-list doit contenir au moins un chapitre.");
  if (!chapters.some(chapter => chapter.items.length > 0)) throw new TypeError("Ajoutez au moins un point de contrôle dans la check-list.");

  // Les colonnes appartiennent au modèle global : aucun chapitre ne peut les remplacer.
  return {
    id: String(input.id || "").trim() || null, type, mode,
    title: String(input.title || "").trim(), description: String(input.description || "").trim(),
    version: Number.isInteger(input.version) && input.version > 0 ? input.version : 1,
    columns, chapters, status: input.status === "ARCHIVED" ? "ARCHIVED" : "DRAFT",
    createdAt: input.createdAt || null, createdBy: input.createdBy || null
  };
}

/**
 * Vérifie qu'une réponse de réalisation utilise uniquement les colonnes du modèle.
 * Les champs sont communs à tous les chapitres de la même check-list.
 * @param {object} template - Modèle de référence.
 * @param {object} answers - Réponses indexées par identifiant de point.
 * @returns {object} Réponses normalisées.
 */
export function normalizeChecklistAnswers(template, answers = {}) {
  const model = createChecklistTemplate(template);
  const allowedColumnIds = new Set(model.columns.map(column => column.id));
  const knownItemIds = new Set(model.chapters.flatMap(chapter => chapter.items.map(item => item.id)));
  const normalized = {};
  for (const [itemId, values] of Object.entries(answers || {})) {
    if (!knownItemIds.has(itemId)) throw new TypeError(`Point de contrôle inconnu : ${itemId}.`);
    if (!values || typeof values !== "object" || Array.isArray(values)) throw new TypeError(`Les réponses du point ${itemId} doivent être un objet.`);
    const row = {};
    for (const [columnId, value] of Object.entries(values)) {
      if (!allowedColumnIds.has(columnId)) throw new TypeError(`Colonne inconnue : ${columnId}.`);
      row[columnId] = value == null ? "" : String(value);
    }
    normalized[itemId] = row;
  }
  return normalized;
}

/**
 * Formate une référence lisible, avec des séquences séparées pour audit et inspection.
 * @param {string} type - AUDIT ou INSPECTION.
 * @param {number} year - Année de la séquence.
 * @param {number} sequence - Numéro séquentiel réservé par le serveur.
 * @returns {string} Référence telle que AUD-2026-0001 ou INS-2026-0001.
 */
export function formatInspectReference(type, year, sequence) {
  const normalizedType = normalizeInspectType(type);
  const numericYear = Number(year), numericSequence = Number(sequence);
  if (!Number.isInteger(numericYear) || numericYear < 2000 || numericYear > 9999) throw new RangeError("L'année de référence est invalide.");
  if (!Number.isSafeInteger(numericSequence) || numericSequence < 1) throw new RangeError("Le numéro séquentiel doit être un entier positif.");
  return `${TYPE_PREFIXES[normalizedType]}-${numericYear}-${String(numericSequence).padStart(4, "0")}`;
}

/**
 * Prépare une réalisation en figeant une copie du modèle utilisé.
 * La copie garantit qu'une future évolution du modèle ne réécrit pas l'historique.
 * @param {object} input - Modèle, référence, contexte et réponses de la réalisation.
 * @returns {object} Dossier de réalisation initialisé.
 */
export function createChecklistRealization(input = {}) {
  const template = createChecklistTemplate(input.template || {});
  if (!input.reference) throw new TypeError("La référence de réalisation est obligatoire.");
  if (input.type && normalizeInspectType(input.type) !== template.type) throw new TypeError("Le type de réalisation ne correspond pas au modèle.");
  return {
    id: String(input.id || "").trim() || null, reference: String(input.reference).trim(),
    type: template.type, templateId: template.id, templateVersion: template.version,
    templateSnapshot: structuredClone(template), organizationId: input.organizationId || null,
    siteId: input.siteId || null, area: String(input.area || "").trim(),
    performedAt: input.performedAt || null, performedBy: input.performedBy || null,
    participants: Array.isArray(input.participants) ? [...input.participants] : [],
    answers: normalizeChecklistAnswers(template, input.answers || {}),
    status: "DRAFT", createdAt: input.createdAt || null, updatedAt: input.updatedAt || null
  };
}

/**
 * Construit un événement de traçabilité standardisé pour une action métier.
 * La persistance append-only et l'horodatage fiable restent à assurer côté serveur.
 * @param {object} input - Identifiant dossier, action, acteur et détails.
 * @returns {object} Événement d'audit prêt à transmettre au service de traçabilité.
 */
export function createInspectAuditEvent(input = {}) {
  if (!input.recordId) throw new TypeError("L'identifiant du dossier est obligatoire.");
  if (!input.action) throw new TypeError("L'action de traçabilité est obligatoire.");
  if (!input.actorId) throw new TypeError("L'identifiant de l'acteur est obligatoire.");
  return {
    recordId: String(input.recordId), action: String(input.action).trim(), actorId: String(input.actorId),
    occurredAt: input.occurredAt || null, reason: String(input.reason || "").trim(),
    changes: input.changes && typeof input.changes === "object" ? structuredClone(input.changes) : {},
    source: "Q-INSPECT"
  };
}
