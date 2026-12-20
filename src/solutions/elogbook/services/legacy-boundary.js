/**
 * Frontière explicite entre le noyau modulaire et E-Logbook historique.
 * Ne charge, ne modifie et ne migre aucune donnée automatiquement.
 */
export const LEGACY_ELOGBOOK = Object.freeze({
  entry: "/index.html",
  assets: Object.freeze(["/style.css", "/js/"]),
  migrationStatus: "not-migrated",
  dataPolicy: "preserve-existing-storage"
});
export function assertLegacyBoundary(target) {
  if (target !== "elogbook") throw new TypeError("Cette frontière ne concerne que E-Logbook.");
  return LEGACY_ELOGBOOK;
}
