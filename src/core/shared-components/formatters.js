/**
 * Utilitaires de formatage extraits de js/01-core.js.
 *
 * ÉTAT DE MIGRATION : extraction parallèle non raccordée à l'application.
 * Le code historique reste utilisé par Q-Logbook v9.30 jusqu'à validation
 * des tests d'équivalence et du raccordement par imports explicites.
 */

/** Échappe les caractères HTML pour une insertion textuelle sûre. */
export function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[character]));
}

/** Formate une date/heure selon la locale française, comme la version historique. */
export function formatDateTime(value) {
  return value ? new Date(value).toLocaleString("fr-FR") : "—";
}

/** Formate uniquement la date selon la locale française. */
export function formatDate(value) {
  return value ? new Date(value).toLocaleDateString("fr-FR") : "—";
}

/** Formate uniquement l'heure selon la locale française. */
export function formatTime(value) {
  return value
    ? new Date(value).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit"
      })
    : "—";
}
