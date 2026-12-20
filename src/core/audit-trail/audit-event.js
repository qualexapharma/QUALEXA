/** Contrat immuable d'un événement de piste d'audit applicative. */
const REQUIRED = ["id", "type", "actorId", "occurredAt", "entityType", "entityId"];

export function createAuditEvent(input) {
  if (!input || typeof input !== "object") throw new TypeError("Un événement est requis.");
  for (const field of REQUIRED) {
    if (typeof input[field] !== "string" || !input[field].trim()) throw new TypeError(`Champ obligatoire invalide : ${field}`);
  }
  const timestamp = Date.parse(input.occurredAt);
  if (!Number.isFinite(timestamp)) throw new TypeError("occurredAt doit être une date ISO valide.");
  return Object.freeze({
    id: input.id,
    type: input.type,
    actorId: input.actorId,
    occurredAt: new Date(timestamp).toISOString(),
    entityType: input.entityType,
    entityId: input.entityId,
    reason: typeof input.reason === "string" ? input.reason : null,
    metadata: input.metadata && typeof input.metadata === "object" ? structuredClone(input.metadata) : null
  });
}

/**
 * Ce contrat normalise les événements, mais ne garantit pas l'inaltérabilité.
 * Une piste d'audit GMP exige un stockage serveur protégé et une validation.
 */
