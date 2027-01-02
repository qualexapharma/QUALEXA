/* ==========================================================================
   QUALEXA — consentement cookies
   Les cookies strictement nécessaires restent actifs. Aucun cookie non
   essentiel n'est autorisé sans choix explicite de l'utilisateur.
   ========================================================================== */
(function(){
  "use strict";
  const COOKIE_NAME = "qx_cookie_consent";
  const CONSENT_VERSION = 1;
  const MAX_AGE = 60 * 60 * 24 * 180;
  const readCookie = () => {
    const part = document.cookie.split("; ").find(item => item.startsWith(COOKIE_NAME + "="));
    if (!part) return null;
    try {
      const value = JSON.parse(decodeURIComponent(part.slice(COOKIE_NAME.length + 1)));
      return value && value.version === CONSENT_VERSION ? value : null;
    } catch (_) { return null; }
  };
  const writeConsent = choices => {
    const record = {
      version: CONSENT_VERSION,
      necessary: true,
      preferences: choices.preferences === true,
      analytics: choices.analytics === true,
      marketing: choices.marketing === true,
      updatedAt: new Date().toISOString()
    };
    const secure = location.protocol === "https:" ? "; Secure" : "";
    document.cookie = COOKIE_NAME + "=" + encodeURIComponent(JSON.stringify(record)) +
      "; Path=/; Max-Age=" + MAX_AGE + "; SameSite=Lax" + secure;
    window.QUALEXA_COOKIE_CONSENT = Object.freeze(record);
    window.dispatchEvent(new CustomEvent("qualexa:cookie-consent-updated", {detail: record}));
    banner.hidden = true;
    panel.hidden = true;
  };
  const existing = readCookie();
  const banner = document.getElementById("qxCookieBanner");
  const panel = document.getElementById("qxCookiePanel");
  const preferences = document.getElementById("qxCookiePreferences");
  const analytics = document.getElementById("qxCookieAnalytics");
  const marketing = document.getElementById("qxCookieMarketing");
  if (!banner || !panel) return;

  /* Interface utilisable par les futurs outils QUALEXA.
     Un script facultatif doit passer par loadScript() ou hasConsent()
     avant toute initialisation : le simple affichage du bandeau ne suffit pas. */
  const getConsent = () => readCookie();
  const hasConsent = category => {
    if (category === "necessary") return true;
    const consent = getConsent();
    return !!(consent && consent[category] === true);
  };
  window.QUALEXA = window.QUALEXA || {};
  window.QUALEXA.cookies = Object.freeze({
    getConsent,
    hasConsent,
    loadScript(url, category, options) {
      if (!["preferences", "analytics", "marketing"].includes(category) || !hasConsent(category)) {
        return Promise.resolve(false);
      }
      let parsed;
      try { parsed = new URL(url, window.location.href); }
      catch (_) { return Promise.reject(new Error("URL de script invalide.")); }
      if (parsed.protocol !== "https:" && parsed.origin !== window.location.origin) {
        return Promise.reject(new Error("Les scripts externes doivent utiliser HTTPS."));
      }
      if (document.querySelector('script[data-qx-consent-src="' + CSS.escape(parsed.href) + '"]')) {
        return Promise.resolve(true);
      }
      return new Promise((resolve, reject) => {
        const script = document.createElement("script");
        script.src = parsed.href;
        script.async = !(options && options.async === false);
        script.dataset.qxConsentSrc = parsed.href;
        script.onload = () => resolve(true);
        script.onerror = () => reject(new Error("Impossible de charger le script autorisé."));
        document.head.appendChild(script);
      });
    }
  });
  if (existing) {
    window.QUALEXA_COOKIE_CONSENT = Object.freeze(existing);
    banner.hidden = true;
  } else {
    banner.hidden = false;
  }
  document.getElementById("qxCookieAcceptAll").addEventListener("click", () =>
    writeConsent({preferences:true, analytics:true, marketing:true}));
  document.getElementById("qxCookieRejectAll").addEventListener("click", () =>
    writeConsent({preferences:false, analytics:false, marketing:false}));
  document.getElementById("qxCookieCustomize").addEventListener("click", () => {
    const current = readCookie();
    preferences.checked = current ? current.preferences : false;
    analytics.checked = current ? current.analytics : false;
    marketing.checked = current ? current.marketing : false;
    panel.hidden = false;
    document.getElementById("qxCookieSave").focus();
  });
  document.getElementById("qxCookieManage").addEventListener("click", () => {
    document.getElementById("qxCookieCustomize").click();
  });
  document.getElementById("qxCookieSave").addEventListener("click", () =>
    writeConsent({preferences:preferences.checked, analytics:analytics.checked, marketing:marketing.checked}));
  document.getElementById("qxCookieCloseSecondary").addEventListener("click", () => {
    panel.hidden = true;
    if (!readCookie()) banner.hidden = false;
  });
  document.getElementById("qxCookieClose").addEventListener("click", () => {
    panel.hidden = true;
    if (!readCookie()) banner.hidden = false;
  });
  panel.addEventListener("click", event => {
    if (event.target === panel) {
      panel.hidden = true;
      if (!readCookie()) banner.hidden = false;
    }
  });
  document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) {
      panel.hidden = true;
      if (!readCookie()) banner.hidden = false;
    }
  });
})();