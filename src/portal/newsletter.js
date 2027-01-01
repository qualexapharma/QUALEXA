/**
 * QUALEXA — inscription à la newsletter.
 * Le navigateur ne conserve jamais l'adresse e-mail : elle est transmise au backend sécurisé.
 */
export function setupNewsletterSignup() {
  if (document.getElementById("qxNewsletterLauncher")) return;

  const launcher = document.createElement("button");
  launcher.id = "qxNewsletterLauncher";
  launcher.className = "qx-newsletter-launcher";
  launcher.type = "button";
  launcher.setAttribute("aria-haspopup", "dialog");
  launcher.setAttribute("aria-expanded", "false");
  launcher.innerHTML = '<span class="qx-newsletter-launcher-icon" aria-hidden="true">✉</span><span>Newsletter</span>';

  const dialog = document.createElement("dialog");
  dialog.id = "qxNewsletterDialog";
  dialog.className = "qx-newsletter-dialog";
  dialog.setAttribute("aria-labelledby", "qxNewsletterTitle");
  dialog.innerHTML = `
    <div class="qx-newsletter-panel">
      <button type="button" class="qx-newsletter-close" aria-label="Fermer la fenêtre">×</button>
      <div class="qx-newsletter-eyebrow"><span></span> QUALEXA · INSIGHTS</div>
      <div class="qx-newsletter-mark" aria-hidden="true">Q.</div>
      <h2 id="qxNewsletterTitle">L’essentiel de la qualité pharmaceutique.</h2>
      <p class="qx-newsletter-intro">Recevez les actualités, nouveautés et contenus QUALEXA directement dans votre boîte e-mail.</p>
      <form class="qx-newsletter-form" novalidate>
        <label for="qxNewsletterEmail">Votre adresse e-mail</label>
        <input id="qxNewsletterEmail" name="email" type="email" autocomplete="email" maxlength="254" placeholder="nom@entreprise.com" required>
        <label class="qx-newsletter-consent">
          <input name="consent" type="checkbox" required>
          <span>J’accepte de recevoir les communications de QUALEXA. Je pourrai me désinscrire à tout moment.</span>
        </label>
        <label class="qx-newsletter-honeypot" aria-hidden="true">Ne pas remplir<input name="website" type="text" tabindex="-1" autocomplete="off"></label>
        <button type="submit" class="qx-newsletter-submit"><span>Confirmer mon inscription</span><span aria-hidden="true">↗</span></button>
      </form>
      <div class="qx-newsletter-result" role="status" aria-live="polite" hidden></div>
      <button type="button" class="qx-newsletter-unsubscribe" hidden>Annuler mon inscription</button>
      <p class="qx-newsletter-privacy">Vos coordonnées sont utilisées uniquement pour la gestion de la newsletter QUALEXA.</p>
    </div>`;

  document.body.append(launcher, dialog);

  const form = dialog.querySelector(".qx-newsletter-form");
  const email = dialog.querySelector("#qxNewsletterEmail");
  const result = dialog.querySelector(".qx-newsletter-result");
  const unsubscribe = dialog.querySelector(".qx-newsletter-unsubscribe");
  const close = () => {
    dialog.close();
    launcher.setAttribute("aria-expanded", "false");
    launcher.focus();
  };

  /** Affiche l'état de confirmation et l'action de désinscription si un jeton existe. */
  function renderStoredSubscription() {
    let token = "";
    try { token = window.localStorage.getItem("qx-newsletter-unsubscribe-token") || ""; } catch { /* stockage indisponible */ }
    unsubscribe.hidden = !token;
  }

  /** Ouvre la fenêtre de newsletter et restaure les commandes disponibles. */
  function openDialog() {
    renderStoredSubscription();
    result.hidden = true;
    if (!form.hidden) result.textContent = "";
    dialog.showModal();
    launcher.setAttribute("aria-expanded", "true");
    email.focus();
  }

  launcher.addEventListener("click", openDialog);
  dialog.querySelector(".qx-newsletter-close").addEventListener("click", close);
  dialog.addEventListener("click", event => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener("close", () => launcher.setAttribute("aria-expanded", "false"));

  form.addEventListener("submit", async event => {
    event.preventDefault();
    result.hidden = false;
    result.className = "qx-newsletter-result";
    result.textContent = "";

    if (!email.validity.valid || !form.elements.consent.checked) {
      result.classList.add("is-error");
      result.textContent = "Saisissez une adresse e-mail valide et confirmez votre accord.";
      return;
    }
    if (form.elements.website.value) return;

    const submit = form.querySelector('button[type="submit"]');
    submit.disabled = true;
    submit.classList.add("is-loading");
    try {
      const response = await fetch("/api/newsletter/subscribe", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ email: email.value.trim(), consent: true })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok || !payload.unsubscribeToken) {
        throw new Error(payload.error || "NEWSLETTER_SUBSCRIPTION_FAILED");
      }
      try { window.localStorage.setItem("qx-newsletter-unsubscribe-token", payload.unsubscribeToken); } catch { /* l'inscription reste confirmée côté serveur */ }
      form.hidden = true;
      result.className = "qx-newsletter-result is-success";
      result.textContent = "Votre inscription est bien enregistrée. Merci de votre confiance.";
      renderStoredSubscription();
    } catch (error) {
      result.className = "qx-newsletter-result is-error";
      result.textContent = error.message === "NEWSLETTER_SERVICE_UNAVAILABLE"
        ? "Le service est momentanément indisponible. Réessayez dans quelques instants."
        : "L’inscription n’a pas pu être enregistrée. Vérifiez votre connexion puis réessayez.";
    } finally {
      submit.disabled = false;
      submit.classList.remove("is-loading");
    }
  });

  unsubscribe.addEventListener("click", async () => {
    let token = "";
    try { token = window.localStorage.getItem("qx-newsletter-unsubscribe-token") || ""; } catch { /* stockage indisponible */ }
    if (!token) {
      unsubscribe.hidden = true;
      return;
    }
    unsubscribe.disabled = true;
    try {
      const response = await fetch("/api/newsletter/unsubscribe", {
        method: "POST",
        headers: { "content-type": "application/json", accept: "application/json" },
        credentials: "same-origin",
        cache: "no-store",
        body: JSON.stringify({ token })
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok || !payload.ok) throw new Error("NEWSLETTER_UNSUBSCRIBE_FAILED");
      try { window.localStorage.removeItem("qx-newsletter-unsubscribe-token"); } catch { /* aucune action supplémentaire */ }
      unsubscribe.hidden = true;
      form.hidden = true;
      result.hidden = false;
      result.className = "qx-newsletter-result is-success";
      result.textContent = "Votre désinscription a bien été prise en compte.";
    } catch {
      result.hidden = false;
      result.className = "qx-newsletter-result is-error";
      result.textContent = "La désinscription n’a pas pu être enregistrée. Réessayez.";
    } finally {
      unsubscribe.disabled = false;
    }
  });

  /** Affiche le bouton flottant uniquement sur l'accueil public. */
  function updateLauncherVisibility() {
    const landing = document.getElementById("landingView");
    const visible = Boolean(landing && !landing.classList.contains("hidden"));
    launcher.hidden = !visible;
    if (!visible && dialog.open) close();
  }

  const observer = new MutationObserver(updateLauncherVisibility);
  const landing = document.getElementById("landingView");
  if (landing) observer.observe(landing, { attributes: true, attributeFilter: ["class"] });
  updateLauncherVisibility();
}
