/**
 * Calcule le stock disponible et le stock en quarantaine à partir des seuls mouvements vérifiés AQ.
 * Les mouvements sont rejoués dans l'ordre de leur date métier, indépendamment de l'ordre d'affichage.
 */
export function calculateInventoryBalances(kind, record, entries = [], { resolveLegacyReference = () => "" } = {}) {
  const normalize = value => String(value ?? "").trim().toLocaleLowerCase("fr-FR");
  const reference = record?.article_reference || (record?.article_id ? resolveLegacyReference(kind, record.article_id) : "");
  const identity = [kind, record?.company_id || "", record?.structure_id || "", normalize(record?.article_designation), normalize(reference), normalize(record?.article_unit)].join("|");
  const approved = entries.map((entry, index) => ({ entry, index })).filter(({ entry }) => {
    if (entry?.inventory_kind !== kind || !["Vérifiée AQ", "Vérifié AQ"].includes(entry.status)) return false;
    const entryReference = entry.article_reference || (entry.article_id ? resolveLegacyReference(kind, entry.article_id) : "");
    const entryIdentity = [kind, entry.company_id || "", entry.structure_id || "", normalize(entry.article_designation), normalize(entryReference), normalize(entry.article_unit)].join("|");
    return entryIdentity === identity;
  });
  approved.sort((a, b) => {
    const dateA = new Date(a.entry.operation_start_at || a.entry.performed_at || a.entry.created_at || 0).getTime();
    const dateB = new Date(b.entry.operation_start_at || b.entry.performed_at || b.entry.created_at || 0).getTime();
    return (Number.isFinite(dateA) ? dateA : 0) - (Number.isFinite(dateB) ? dateB : 0) || a.index - b.index;
  });
  let available = 0;
  let quarantined = 0;
  for (const { entry } of approved) {
    const quantity = Number(entry.movement_quantity);
    if (!Number.isFinite(quantity) || quantity <= 0) continue;
    const type = String(entry.movement_type || "");
    if (type === "Inventaire") {
      available = quantity;
    } else if (type === "Mise en quarantaine") {
      available -= quantity;
      quarantined += quantity;
    } else if (type === "Libération") {
      quarantined -= quantity;
      available += quantity;
    } else if (["Réception", "Retour de consommation", "Retour de pièce non utilisée", "Transfert entrant", "Ajustement positif"].includes(type)) {
      available += quantity;
    } else if ((kind === "reagent" && ["Consommation", "Transfert sortant", "Ajustement négatif", "Élimination"].includes(type)) ||
      (kind === "spare" && ["Sortie pour intervention", "Installation sur équipement", "Transfert sortant", "Ajustement négatif", "Mise au rebut"].includes(type))) {
      available -= quantity;
    }
  }
  return Object.freeze({ available, quarantined });
}

/**
 * Vérifie qu'un mouvement de stock peut être déclaré sans rendre les soldes négatifs.
 */
export function validateInventoryMovement(kind, type, quantity, balances = {}) {
  const amount = Number(quantity);
  const available = Number(balances.available ?? 0);
  const quarantined = Number(balances.quarantined ?? 0);
  if (!Number.isFinite(amount) || amount <= 0) return { valid: false, code: "INVALID_QUANTITY" };
  if (type === "Mise en quarantaine" && amount > available) return { valid: false, code: "INSUFFICIENT_AVAILABLE_STOCK" };
  if (type === "Libération" && amount > quarantined) return { valid: false, code: "INSUFFICIENT_QUARANTINED_STOCK" };
  const outbound = (kind === "reagent" && ["Consommation", "Transfert sortant", "Ajustement négatif", "Élimination"].includes(type)) ||
    (kind === "spare" && ["Sortie pour intervention", "Installation sur équipement", "Transfert sortant", "Ajustement négatif", "Mise au rebut"].includes(type));
  if ((outbound || type === "Mise en quarantaine") && amount > available) return { valid: false, code: "INSUFFICIENT_AVAILABLE_STOCK" };
  if (type === "Inventaire" || ["Réception", "Retour de consommation", "Retour de pièce non utilisée", "Transfert entrant", "Ajustement positif"].includes(type)) return { valid: true, code: "OK" };
  if (type === "Libération" || type === "Mise en quarantaine" || outbound) return { valid: true, code: "OK" };
  return { valid: false, code: "UNKNOWN_MOVEMENT_TYPE" };
}
