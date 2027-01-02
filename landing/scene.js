import { QUALEXA_MODULES } from "./modules.js";

const ICONS = {
  book:'<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 0 4 22z"/><path d="M4 5.5v14A2.5 2.5 0 0 1 6.5 17H20M8 7h8M8 11h8"/>',
  clipboard:'<rect x="5" y="5" width="14" height="16" rx="2"/><path d="M9 5V3h6v2M8 10h8M8 14h8M8 18h5"/>',
  target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  shield:'<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z"/><path d="m8.5 12 2.2 2.2 4.8-5"/>',
  graduation:'<path d="m2 9 10-5 10 5-10 5z"/><path d="M6 11v5c3.5 3 8.5 3 12 0v-5M22 9v6"/>',
  flask:'<path d="M9 3h6M10 3v7l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/><path d="M8 15h8"/>',
  search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M8 10.5h5M10.5 8v5"/>',
  network:'<circle cx="12" cy="5" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="18" r="2.5"/><path d="m10.8 7.2-4.6 8.6m7-8.6 4.6 8.6M7.5 18h9"/>'
};
const STATUS = {
  "legacy-active":"Runtime historique actif",
  active:"Prototype / fonctions locales",
  development:"En développement",
  planned:"Structure préparée"
};

/** Construit les cartes de l'écosystème à partir du catalogue vérifié, sans créer de modules fictifs. */
function renderModuleCards() {
  const host = document.querySelector("[data-qx-motion-modules]");
  if (!host) return;
  host.innerHTML = QUALEXA_MODULES.map(module => {
    const icon = ICONS[module.icone] || ICONS.network;
    return `<article class="qx-motion-module" data-module-id="${module.id}" tabindex="0" aria-label="${module.nom} — ${module.description}">
      <span class="qx-motion-module-icon" aria-hidden="true"><svg viewBox="0 0 24 24">${icon}</svg></span>
      <span><b>${module.nom}</b><small>${module.description}</small></span>
    </article>`;
  }).join("");
}

/** Dessine un champ de particules discret, suspendu quand le hero ou l'onglet n'est pas visible. */
function initParticleField() {
  const canvas = document.querySelector(".qx-motion-canvas");
  const hero = document.querySelector(".qx-motion-hero");
  const context = canvas?.getContext("2d", { alpha: true });
  if (!canvas || !hero || !context) return;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const mobile = window.matchMedia("(max-width: 760px)").matches;
  const count = reduced ? 0 : mobile ? 24 : 58;
  let width = 0, height = 0, frame = 0, visible = true, running = false;
  const particles = Array.from({ length: count }, () => ({
    x: Math.random(), y: Math.random(), z: .25 + Math.random() * .75,
    radius: .45 + Math.random() * 1.35, speed: .00008 + Math.random() * .0002
  }));

  /** Ajuste le canvas au conteneur avec un ratio de pixels plafonné à 1,5. */
  function resize() {
    const box = canvas.getBoundingClientRect();
    width = Math.max(1, box.width); height = Math.max(1, box.height);
    const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (reduced) draw(0);
  }

  /** Rend une image de particules et ne programme une nouvelle frame qu'en mode actif. */
  function draw() {
    context.clearRect(0, 0, width, height);
    particles.forEach(p => {
      p.y -= p.speed * (mobile ? .65 : 1);
      if (p.y < -.02) { p.y = 1.02; p.x = Math.random(); }
      const alpha = .18 + p.z * .5;
      context.beginPath();
      context.arc(p.x * width, p.y * height, p.radius * p.z, 0, Math.PI * 2);
      context.fillStyle = `rgba(111,220,255,${alpha})`;
      context.shadowBlur = 8 * p.z;
      context.shadowColor = "rgba(39,170,255,.65)";
      context.fill();
    });
    context.shadowBlur = 0;
  }

  /** Boucle de rendu suspendue lorsque le document ou la section n'est plus visible. */
  function tick() {
    if (!running || reduced) return;
    draw();
    frame = requestAnimationFrame(tick);
  }
  function sync() {
    const shouldRun = visible && !document.hidden && !reduced;
    if (shouldRun && !running) { running = true; frame = requestAnimationFrame(tick); }
    if (!shouldRun && running) { running = false; cancelAnimationFrame(frame); }
  }
  const observer = new IntersectionObserver(entries => {
    visible = entries[0]?.isIntersecting ?? true;
    sync();
  }, { threshold: .05 });
  observer.observe(hero);
  document.addEventListener("visibilitychange", sync);
  window.addEventListener("resize", resize, { passive: true });
  resize();
  sync();
}

renderModuleCards();
initParticleField();
