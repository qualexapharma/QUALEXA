/** Suivi des compétences : une carte par formation, filtrable. Les statuts viennent du store. */
const LABELS = { "en cours": "En cours", "à démarrer": "À démarrer", "acquise": "Acquises" };
const esc = value => String(value ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Regroupe les compétences par parcours, les parcours commencés en premier. */
export function groupCompetencies(store) {
  const progress = store.getProgress();
  const groups = new Map();
  for (const item of store.getCompetencySummary()) {
    if (!groups.has(item.courseId)) {
      const lessons = store.getCourse(item.courseId)?.lessons || [];
      const record = progress[item.courseId] || {};
      const done = lessons.filter(lesson => record.completedLessons?.includes(lesson.id)).length;
      groups.set(item.courseId, { id: item.courseId, title: item.courseTitle, status: item.status, skills: [],
        remaining: lessons.length - done, percent: lessons.length ? Math.round(done / lessons.length * 100) : 0,
        passed: Boolean(record.quizResults?.at(-1)?.passed) });
    }
    groups.get(item.courseId).skills.push(item.competency);
  }
  const rank = Object.keys(LABELS);
  return [...groups.values()].sort((a, b) => rank.indexOf(a.status) - rank.indexOf(b.status));
}

export function mountCompetencies(container, store) {
  const panel = container.querySelector(".qxa-competency-panel");
  if (!panel) return;
  const groups = groupCompetencies(store);
  const count = status => groups.filter(g => g.status === status).reduce((n, g) => n + g.skills.length, 0);
  let filter = groups.some(g => g.status === "en cours") ? "en cours" : "";
  function card(g) {
    const todo = [g.remaining ? g.remaining + " leçon(s) à terminer" : "", g.passed ? "" : "évaluation à réussir"].filter(Boolean).join(" · ");
    return `<article class="qxa-skill-card" data-status="${g.status}">
      <div class="qxa-skill-ring" style="--p:${g.percent}" role="img" aria-label="${g.percent} % des leçons terminées"><span>${g.percent}%</span></div>
      <div><small>${g.status === "acquise" ? "✓ Acquise" : LABELS[g.status]}</small><h3>${esc(g.title)}</h3><p>${todo || "Leçons terminées et évaluation réussie."}</p></div>
      <details><summary>${g.skills.length} compétence(s) visée(s)</summary><ul>${g.skills.map(s => `<li>${esc(s)}</li>`).join("")}</ul></details>
      <button type="button" class="qxa-secondary" data-course="${esc(g.id)}">${g.status === "à démarrer" ? "Commencer" : g.status === "acquise" ? "Revoir" : "Continuer"} →</button></article>`;
  }
  function render() {
    const shown = groups.filter(g => !filter || g.status === filter);
    const chip = (value, label) => `<button type="button" data-skill-filter="${value}" aria-pressed="${filter === value}">${label}</button>`;
    panel.innerHTML = `<span class="qxa-eyebrow">DÉVELOPPEMENT PROFESSIONNEL</span><h2>Suivi des compétences</h2>
      <p>Une compétence est acquise lorsque les leçons de la formation sont terminées et l'évaluation finale réussie. L'anneau mesure les leçons.</p>
      <div class="qxa-skill-filters">${chip("", "Toutes (" + groups.reduce((n, g) => n + g.skills.length, 0) + ")")}${Object.entries(LABELS).map(([s, label]) => chip(s, `${label} (${count(s)})`)).join("")}</div>
      <div class="qxa-skill-grid">${shown.map(card).join("") || "<p>Aucune compétence dans cette catégorie.</p>"}</div>`;
  }
  panel.addEventListener("click", event => {
    const button = event.target.closest("[data-skill-filter]");
    if (!button) return;
    filter = button.dataset.skillFilter;
    render();
  });
  render();
}