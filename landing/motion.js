/** Initialise les animations d'accueil, les interactions 3D et les révélations au défilement. */
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
const hero = document.querySelector(".qx-motion-hero");
const stage = document.querySelector(".qx-motion-stage");

/** Applique une parallaxe limitée à huit degrés, désactivée sur mobile et en mode réduit. */
function initPointerParallax() {
  if (!hero || !stage || reducedMotion.matches || window.matchMedia("(max-width: 900px)").matches) return;
  let rect = stage.getBoundingClientRect();
  /** Met à jour les angles de la scène et des cartes selon la position du pointeur. */
  function move(event) {
    rect = stage.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width - .5;
    const y = (event.clientY - rect.top) / rect.height - .5;
    const rx = Math.max(-8, Math.min(8, -y * 16));
    const ry = Math.max(-8, Math.min(8, x * 16));
    stage.style.setProperty("--qx-camera-x", rx.toFixed(2) + "deg");
    stage.style.setProperty("--qx-camera-y", ry.toFixed(2) + "deg");
    stage.querySelector(".qx-motion-portal-wrap")?.style.setProperty("rotate", `${rx * .25}deg ${ry * .25}deg`);
    stage.querySelectorAll(".qx-motion-module").forEach((card, index) => {
      const side = index < 4 ? -1 : 1;
      card.style.setProperty("--qx-card-tilt", (ry * side * .22).toFixed(2) + "deg");
    });
  }
  /** Réinitialise doucement la caméra lorsque le pointeur quitte le hero. */
  function reset() {
    stage.style.setProperty("--qx-camera-x", "0deg");
    stage.style.setProperty("--qx-camera-y", "0deg");
    stage.querySelector(".qx-motion-portal-wrap")?.style.removeProperty("rotate");
    stage.querySelectorAll(".qx-motion-module").forEach(card => card.style.removeProperty("--qx-card-tilt"));
  }
  hero.addEventListener("pointermove", move, { passive: true });
  hero.addEventListener("pointerleave", reset, { passive: true });
}

/** Anime chaque grande section une seule fois à son entrée dans la zone visible. */
function initSectionReveals() {
  const sections = document.querySelectorAll("#landingView main > section:not(.qx-motion-hero), #landingView .qx-ecosystem-section, #landingView .qx-platforms-section");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) {
    sections.forEach(section => section.classList.add("qx-motion-visible"));
    return;
  }
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("qx-motion-visible");
      observer.unobserve(entry.target);
    });
  }, { threshold: .12, rootMargin: "0px 0px -8% 0px" });
  sections.forEach(section => {
    section.classList.add("qx-motion-reveal");
    observer.observe(section);
  });
}

/** Lance la traversée du portail avant de transmettre le clic au véritable bouton de connexion existant. */
function initPortalEntry() {
  const button = document.getElementById("qxMotionEnter");
  if (!button) return;
  button.addEventListener("click", event => {
    event.preventDefault();
    event.stopImmediatePropagation();
    if (button.disabled) return;
    button.disabled = true;
    if (reducedMotion.matches || !hero) {
      document.querySelector("#landingView [data-open-login]:not(#qxMotionEnter)")?.click();
      return;
    }
    hero.classList.add("qx-entering");
    window.setTimeout(() => {
      const existingLogin = document.querySelector("#landingView [data-open-login]:not(#qxMotionEnter)");
      if (existingLogin) existingLogin.click();
      else button.disabled = false;
    }, 1200);
  }, true);
}

/** Met à jour les animations lorsque le réglage d'accessibilité change à chaud. */
function handleMotionPreference() {
  if (!reducedMotion.matches) return;
  hero?.classList.remove("qx-entering");
  document.querySelectorAll(".qx-motion-reveal").forEach(section => section.classList.add("qx-motion-visible"));
}

initPointerParallax();
initSectionReveals();
initPortalEntry();
reducedMotion.addEventListener?.("change", handleMotionPreference);
