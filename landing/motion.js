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
  const root = document.querySelector("#landingView");
  if (!root) return;
  const sections = [...root.querySelectorAll("main > section, main > .trust-strip, .landing-footer")]
    .filter(section => !section.closest(".qx-login-dialog,.qx-overview-modal,.consulting-modal"));
  const childSelector = [
    ".qx-ecosystem-pillars article", "#solutions .product-card",
    ".consulting-services > div", ".qx-expertise-domain", ".qx-platform-card",
    ".qx-academy-features > *", ".qx-diagnostic-card"
  ].join(",");
  if (reducedMotion.matches || !("IntersectionObserver" in window)) {
    sections.forEach(section => section.classList.add("qx-motion-visible"));
    root.querySelectorAll(childSelector).forEach(item => item.classList.add("qx-motion-visible"));
    return;
  }
  const childObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.add("qx-motion-visible");
      childObserver.unobserve(entry.target);
    });
  }, { threshold: .16, rootMargin: "0px 0px -5% 0px" });
  const sectionObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      const section = entry.target;
      section.classList.add("qx-motion-visible");
      sectionObserver.unobserve(section);
      section.querySelectorAll(childSelector).forEach((item, index) => {
        item.classList.add("qx-motion-child-reveal");
        item.style.setProperty("--qx-child-delay", Math.min(index, 7) * 75 + "ms");
        childObserver.observe(item);
      });
    });
  }, { threshold: .1, rootMargin: "0px 0px -7% 0px" });
  sections.forEach(section => {
    section.classList.add("qx-motion-reveal");
    sectionObserver.observe(section);
  });
}

/** Synchronise les liens de navigation avec la section visible sans modifier les destinations. */
function initLandingNavigation() {
  const root = document.querySelector("#landingView");
  if (!root || !("IntersectionObserver" in window)) return;
  const links = [...root.querySelectorAll('.landing-nav a[href^="#"]')];
  const targets = links.map(link => document.querySelector(link.getAttribute("href"))).filter(Boolean);
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      links.forEach(link => link.classList.toggle("qx-nav-active", link.hash === "#" + entry.target.id));
    });
  }, { rootMargin: "-25% 0px -60% 0px", threshold: 0 });
  targets.forEach(target => observer.observe(target));
}

/** Active des micro-interactions tactiles et clavier sur les cartes des sections publiques. */
function initLandingCardInteractions() {
  const root = document.querySelector("#landingView");
  if (!root || reducedMotion.matches) return;
  root.querySelectorAll("#solutions .product-card, .qx-ecosystem-pillars article, .consulting-services > div, .qx-platform-card").forEach(card => {
    card.addEventListener("pointermove", event => {
      if (event.pointerType !== "mouse" || window.matchMedia("(max-width:760px)").matches) return;
      const box = card.getBoundingClientRect();
      const px = (event.clientX - box.left) / box.width - .5;
      const py = (event.clientY - box.top) / box.height - .5;
      card.style.setProperty("--qx-card-rx", (-py * 3).toFixed(2) + "deg");
      card.style.setProperty("--qx-card-ry", (px * 3).toFixed(2) + "deg");
    }, { passive: true });
    card.addEventListener("pointerleave", () => {
      card.style.removeProperty("--qx-card-rx");
      card.style.removeProperty("--qx-card-ry");
    }, { passive: true });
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
  document.querySelectorAll(".qx-motion-reveal,.qx-motion-child-reveal").forEach(section => section.classList.add("qx-motion-visible"));
}

initPointerParallax();
initSectionReveals();
initLandingNavigation();
initLandingCardInteractions();
initPortalEntry();
reducedMotion.addEventListener?.("change", handleMotionPreference);


/** Ambiance de scène liée au scroll : mesure légère par frame, sans animation hors écran. */
function initCinematicSceneTracking() {
  const root = document.querySelector("#landingView");
  if (!root) return;
  const scenes = [...root.querySelectorAll(".qx-story-chapter")];
  if (!scenes.length) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (reduced.matches) {
    scenes.forEach(scene => scene.classList.add("qx-scene-in-view"));
    return;
  }
  let scheduled = false;
  let active = null;
  function update() {
    scheduled = false;
    const focusLine = window.innerHeight * .52;
    scenes.forEach(scene => {
      const rect = scene.getBoundingClientRect();
      const visible = rect.bottom > 0 && rect.top < window.innerHeight;
      scene.classList.toggle("qx-scene-in-view", visible);
      if (!visible) return;
      const center = rect.top + rect.height * .5;
      const offset = Math.max(-1, Math.min(1, (center - focusLine) / Math.max(1, window.innerHeight)));
      scene.style.setProperty("--qx-scene-y", (45 + offset * 12).toFixed(1) + "%");
      scene.style.setProperty("--qx-scene-x", (50 - offset * 8).toFixed(1) + "%");
      if (!active || Math.abs(center - focusLine) < Math.abs(active.center - focusLine)) active = { scene, center };
    });
    active = null;
  }
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(update);
  }
  window.addEventListener("scroll", schedule, { passive:true });
  window.addEventListener("resize", schedule, { passive:true });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) schedule(); });
  schedule();
}

initCinematicSceneTracking();
