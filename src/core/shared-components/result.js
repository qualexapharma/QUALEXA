/** Résultat standardisé pour les services QUALEXA. */
export const ok = value => Object.freeze({ ok: true, value, error: null });
export const fail = (code, message, details = null) => Object.freeze({ ok: false, value: null, error: Object.freeze({ code, message, details }) });
