/**
 * Adaptateur de persistance locale versionné.
 * Il ne remplace pas le stockage historique : chaque domaine doit choisir
 * explicitement une clé distincte avant toute migration.
 */
export function createLocalJsonStore({ storage = globalThis.localStorage, key, schemaVersion = 1 } = {}) {
  if (!storage || typeof storage.getItem !== "function" || typeof storage.setItem !== "function") {
    throw new TypeError("Un adaptateur Storage compatible est requis.");
  }
  if (typeof key !== "string" || !key.trim()) throw new TypeError("Une clé de stockage est requise.");
  if (!Number.isInteger(schemaVersion) || schemaVersion < 1) throw new TypeError("schemaVersion invalide.");

  function read() {
    const raw = storage.getItem(key);
    if (raw === null) return { ok: true, value: null, revision: 0, schemaVersion };
    try {
      const record = JSON.parse(raw);
      if (!record || record.schemaVersion !== schemaVersion || !Number.isInteger(record.revision) || !("value" in record)) {
        return { ok: false, error: { code: "STORE_SCHEMA_INVALID", message: "Format ou version de stockage incompatible." } };
      }
      return { ok: true, value: record.value, revision: record.revision, schemaVersion };
    } catch {
      return { ok: false, error: { code: "STORE_JSON_INVALID", message: "Données JSON illisibles ; aucune donnée n'a été écrasée." } };
    }
  }

  function write(value, { expectedRevision } = {}) {
    const current = read();
    if (!current.ok) return current;
    if (expectedRevision !== undefined && expectedRevision !== current.revision) {
      return { ok: false, error: { code: "STORE_CONFLICT", message: "La donnée a été modifiée depuis sa lecture.", expectedRevision, actualRevision: current.revision } };
    }
    const record = { schemaVersion, revision: current.revision + 1, value };
    try {
      storage.setItem(key, JSON.stringify(record));
      return { ok: true, revision: record.revision };
    } catch (error) {
      return { ok: false, error: { code: "STORE_WRITE_FAILED", message: "Échec de persistance locale.", cause: error?.name || "Error" } };
    }
  }

  return Object.freeze({ read, write, key, schemaVersion });
}
