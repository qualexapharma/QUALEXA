/* QUALEXA — narration cinématique inspirée du scroll storytelling Deepfrost.
   Navigation non intrusive : aucune section, donnée ou fonction métier n'est remplacée. */
(() => {
  const root = document.getElementById("landingView");
  if (!root || root.querySelector(".qx-story-progress")) return;

  const chapters = [
    { id:"ecosystem", label:"L'écosystème", number:"01" },
    { id:"solutions", label:"Les applications", number:"02" },
    { id:"consulting", label:"L'expertise", number:"03" },
    { id:"academy", label:"La formation", number:"04" }
  ].map(item => ({ ...item, element: root.querySelector("#" + item.id) }))
   .filter(item => item.element);
  if (!chapters.length) return;

  const progress = document.createElement("div");
  progress.className = "qx-story-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "Progression dans la présentation QUALEXA");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  progress.setAttribute("aria-valuenow", "0");
  progress.innerHTML = '<span class="qx-story-progress-fill"></span>';
  root.append(progress);

  const rail = document.createElement("nav");
  rail.className = "qx-story-rail";
  rail.setAttribute("aria-label", "Chapitres de la présentation");
  rail.innerHTML = chapters.map(chapter =>
    '<a class="qx-story-stop" href="#' + chapter.id + '" data-story-target="' + chapter.id + '" aria-label="' + chapter.number + ' — ' + chapter.label + '" title="' + chapter.label + '">' +
      '<span class="qx-story-stop-number">' + chapter.number + '</span><span class="qx-story-stop-label">' + chapter.label + '</span><i aria-hidden="true"></i></a>'
  ).join("");
  root.append(rail);

  const links = [...rail.querySelectorAll("a")];
  let activeId = chapters[0].id;
  let ticking = false;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function updateProgress() {
    ticking = false;
    const doc = document.documentElement;
    const max = Math.max(1, doc.scrollHeight - window.innerHeight);
    const value = Math.max(0, Math.min(100, window.scrollY / max * 100));
    progress.style.setProperty("--qx-story-progress", value + "%");
    progress.setAttribute("aria-valuenow", String(Math.round(value)));
  }
  function requestProgress() {
    if (!ticking) {
      ticking = true;
      window.requestAnimationFrame(updateProgress);
    }
  }
  function setActive(id) {
    if (!chapters.some(chapter => chapter.id === id)) return;
    activeId = id;
    links.forEach(link => {
      const active = link.dataset.storyTarget === id;
      link.classList.toggle("is-active", active);
      if (active) link.setAttribute("aria-current", "location");
      else link.removeAttribute("aria-current");
    });
  }

  const observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible) setActive(visible.target.id);
  }, { rootMargin: "-28% 0px -52% 0px", threshold: [0, .12, .3, .55] });
  chapters.forEach(chapter => observer.observe(chapter.element));

  links.forEach(link => link.addEventListener("click", event => {
    const target = root.querySelector("#" + link.dataset.storyTarget);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    setActive(link.dataset.storyTarget);
    if (history.replaceState) history.replaceState(null, "", "#" + link.dataset.storyTarget);
  }));

  window.addEventListener("scroll", requestProgress, { passive: true });
  window.addEventListener("resize", requestProgress, { passive: true });
  updateProgress();
  setActive(activeId);
})();
