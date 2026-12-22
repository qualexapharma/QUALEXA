/**
 * QUALEXA Q-RISKI — V1.01
 * Socle d'interface et point d'entrée du module.
 * Aucun dossier d'analyse n'est encore créé ou persisté dans cette version.
 */
export const Q_RISKI_VERSION = "1.01";

const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, char => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
}[char]));

export function mountQRiski(root, { user = null } = {}) {
  if (!root) throw new TypeError("Q_RISKI_ROOT_REQUIRED");

  const displayName = escapeHtml(user?.full_name || user?.name || user?.username || "Utilisateur QUALEXA");
  root.innerHTML = `
    <div class="qri-shell">
      <header class="qri-header">
        <div class="qri-brand">
          <span class="qri-mark" aria-hidden="true">RK</span>
          <span><strong>QUALEXA Q-RISKI</strong><small>QUALITY RISK MANAGEMENT</small></span>
        </div>
        <div class="qri-header-actions">
          <span class="qri-user">${displayName}</span>
          <button type="button" class="qri-button qri-button-light" data-qri-back>← Retour aux Q-APP</button>
        </div>
      </header>

      <main class="qri-main">
        <section class="qri-hero">
          <div>
            <span class="qri-eyebrow">ESPACE DE GESTION DES RISQUES</span>
            <h1>Analyser. Évaluer. Maîtriser.</h1>
            <p>Un espace dédié à la réalisation et à la documentation des analyses de risques selon les méthodes AMDEC.</p>
          </div>
          <div class="qri-hero-version"><span>VERSION DU MODULE</span><strong>1.01</strong><small>Fondation technique</small></div>
        </section>

        <section class="qri-section">
          <div class="qri-section-heading">
            <div><span class="qri-eyebrow">MÉTHODOLOGIES</span><h2>Analyses de risques</h2></div>
            <span class="qri-status">Développement initial</span>
          </div>
          <div class="qri-method-grid">
            <article class="qri-method-card">
              <div class="qri-method-top"><span class="qri-method-code">AMDEC / 01</span><span class="qri-pill">Méthode initiale</span></div>
              <h3>AMDEC simple</h3>
              <p>Identification structurée des défaillances, causes, effets et évaluation de la criticité.</p>
              <ul><li>Gravité, occurrence et détectabilité</li><li>Calcul du NPR</li><li>Mesures de maîtrise</li></ul>
              <span class="qri-method-foot">Développement prévu en V1.03</span>
            </article>
            <article class="qri-method-card qri-method-featured">
              <div class="qri-method-top"><span class="qri-method-code">AMDEC / 02</span><span class="qri-pill qri-pill-teal">Méthode avancée</span></div>
              <h3>AMDEC développée</h3>
              <p>Analyse approfondie avec justifications, suivi détaillé des actions et réévaluation du risque résiduel.</p>
              <ul><li>Causes et conséquences multiples</li><li>Plan de maîtrise et suivi des actions</li><li>Calcul et justification du risque résiduel</li></ul>
              <span class="qri-method-foot">Développement prévu en V1.04 à V1.06</span>
            </article>
          </div>
        </section>

        <section class="qri-section qri-foundation">
          <div><span class="qri-eyebrow">SOCLE FONCTIONNEL</span><h2>Une construction progressive</h2><p>La première version met en place l'espace Q-RISKI et son architecture d'accueil. La création des analyses, les calculs AMDEC, les matrices et les exports seront ajoutés dans les versions dédiées.</p></div>
          <div class="qri-roadmap">
            <div><b>V1.01</b><span>Fondation et interface</span><em>En cours</em></div>
            <div><b>V1.02</b><span>Gestion des analyses</span><em>À venir</em></div>
            <div><b>V1.03–1.06</b><span>AMDEC et maîtrise des risques</span><em>À venir</em></div>
            <div><b>V1.07</b><span>Rapports PDF professionnels</span><em>À venir</em></div>
          </div>
        </section>

        <p class="qri-notice" role="note">V1.01 — Le socle d'interface est initialisé. Aucune analyse n'est encore enregistrée et aucun calcul de criticité n'est présenté comme opérationnel.</p>
      </main>
      <footer class="qri-footer">QUALEXA Q-RISKI · V1.01 · Module autonome</footer>
    </div>`;

  root.querySelector("[data-qri-back]")?.addEventListener("click", () => {
    root.dispatchEvent(new CustomEvent("riski:back", { bubbles: true }));
  });
}
