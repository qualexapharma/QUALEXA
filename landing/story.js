/* QUALEXA — expérience narrative complète.
   Navigation cinématique du premier écran au contact, sans remplacer les contenus ni les fonctions métier. */
(() => {
  const root = document.getElementById("landingView");
  if (!root || root.querySelector(".qx-story-progress")) return;

  const definitions = [
    { selector:".qx-motion-hero", id:"qxChapterIntro", label:"Introduction", number:"01" },
    { selector:"#ecosystem", id:"ecosystem", label:"Écosystème", number:"02" },
    { selector:"#solutions", id:"solutions", label:"Applications", number:"03" },
    { selector:"#consulting", id:"consulting", label:"Expertise", number:"04" },
    { selector:"#academy", id:"academy", label:"Académie", number:"05" },
    { selector:".regulatory-note", id:"qxChapterCommitments", label:"Engagements", number:"06" },
    { selector:".landing-footer", id:"qxChapterContact", label:"Contact", number:"07" }
  ];

  const chapters = definitions.map(item => {
    const element = root.querySelector(item.selector);
    if (!element) return null;
    if (!element.id) element.id = item.id;
    element.classList.add("qx-story-chapter");
    element.dataset.qxChapter = item.number;
    return { ...item, element };
  }).filter(Boolean);
  if (!chapters.length) return;

  const progress = document.createElement("div");
  progress.className = "qx-story-progress";
  progress.setAttribute("role", "progressbar");
  progress.setAttribute("aria-label", "Progression dans la présentation QUALEXA");
  progress.setAttribute("aria-valuemin", "0");
  progress.setAttribute("aria-valuemax", "100");
  progress.setAttribute("aria-valuenow", "0");
  progress.innerHTML = '<span class="qx-story-progress-fill"></span>';

  const rail = document.createElement("nav");
  rail.className = "qx-story-rail";
  rail.setAttribute("aria-label", "Navigation dans les scènes QUALEXA");
  rail.innerHTML = chapters.map(chapter =>
    '<a class="qx-story-stop" href="#' + chapter.id + '" data-story-target="' + chapter.id + '" aria-label="' + chapter.number + ' — ' + chapter.label + '" title="' + chapter.label + '">' +
      '<span class="qx-story-stop-number">' + chapter.number + '</span><span class="qx-story-stop-label">' + chapter.label + '</span><i aria-hidden="true"></i></a>'
  ).join("");
  root.append(progress, rail);

  const links = [...rail.querySelectorAll("a")];
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let ticking = false;
  let activeId = chapters[0].id;

  function updateProgress() {
    ticking = false;
    const start = root.getBoundingClientRect().top + window.scrollY;
    const span = Math.max(1, root.offsetHeight - window.innerHeight);
    const value = Math.max(0, Math.min(100, (window.scrollY - start) / span * 100));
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
    chapters.forEach(chapter => chapter.element.classList.toggle("qx-story-current", chapter.id === id));
  }

  const observer = new IntersectionObserver(entries => {
    const visible = entries.filter(entry => entry.isIntersecting)
      .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
    if (visible) setActive(visible.target.id);
  }, { rootMargin: "-32% 0px -48% 0px", threshold: [0, .12, .3, .55] });
  chapters.forEach(chapter => observer.observe(chapter.element));

  links.forEach(link => link.addEventListener("click", event => {
    const target = root.querySelector("#" + link.dataset.storyTarget);
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: reduced.matches ? "auto" : "smooth", block: "start" });
    setActive(link.dataset.storyTarget);
    if (history.replaceState) history.replaceState(null, "", "#" + link.dataset.storyTarget);
  }));

  window.addEventListener("scroll", requestProgress, { passive: true });
  window.addEventListener("resize", requestProgress, { passive: true });
  reduced.addEventListener?.("change", requestProgress);
  updateProgress();
  setActive(activeId);
})();
