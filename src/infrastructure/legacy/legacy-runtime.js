/**
 * Adaptateur de compatibilité du runtime E-Logbook historique.
 *
 * Responsabilité unique : charger les scripts classiques conservés, dans
 * l'ordre validé, jusqu'à l'extraction complète de leurs dépendances.
 * Ne transforme, ne migre et ne supprime aucune donnée.
 */
export const LEGACY_RUNTIME_SCRIPTS = Object.freeze([
  "js/01-core.js",
  "js/02-landing.js",
  "js/03-supplementary-registers.js",
  "js/04-app-dashboard-equipment.js",
  "js/05-audit.js",
  "js/06-operations-workflow.js",
  "js/07-exports-settings.js",
  "js/08-authentication.js",
  "js/09-users-permissions.js",
  "js/10-csv-import.js"
]);

export function loadClassicScript(src, { documentRef = globalThis.document } = {}) {
  if (!documentRef?.createElement || !documentRef?.body?.append) {
    return Promise.reject(new TypeError("Un document avec body est requis."));
  }
  return new Promise((resolve, reject) => {
    const script = documentRef.createElement("script");
    // Cache bust ciblé du script CORE d’administration sans modifier l’ordre historique du runtime.
    const resolvedSrc = src === "js/09-users-permissions.js" ? src + "?v=1.39" : src;
    script.src = new URL(resolvedSrc, documentRef.baseURI).href;
    script.async = false;
    script.onload = () => resolve(src);
    script.onerror = () => reject(new Error(`Échec du chargement du composant historique : ${src}`));
    documentRef.body.append(script);
  });
}

export async function loadLegacyRuntime({ scripts = LEGACY_RUNTIME_SCRIPTS, load = loadClassicScript } = {}) {
  const loaded = [];
  for (const src of scripts) {
    await load(src);
    loaded.push(src);
  }
  return loaded;
}
