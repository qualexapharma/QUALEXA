/** Parcours métiers : suites ordonnées de formations. La progression reste celle de chaque formation. */
const ids = (...numbers) => numbers.map(n => "academoe-aq-" + String(n).padStart(2, "0"));
const CORE_COURSES = [1, 2, 15];

export const LEARNING_PATHS = Object.freeze([
  { id: "onboarding", title: "Nouvel arrivant", goal: "Acquérir les bases à l'intégration.", courses: ids(1, 2) },
  { id: "deviations", title: "Maîtrise des déviations", goal: "Investiguer, traiter et suivre les écarts.", courses: ids(...CORE_COURSES, 3, 14, 19, 20) },
  { id: "auditor", title: "Auditeur", goal: "Préparer et conduire des audits.", courses: ids(...CORE_COURSES, 7, 18, 3, 13, 21) },
  { id: "validation", title: "Expert validation", goal: "Qualification, validation et maîtrise des changements.", courses: ids(...CORE_COURSES, 5, 16, 17, 22, 13, 14) },
  { id: "qc", title: "Contrôle qualité", goal: "Laboratoire, résultats hors spécification et données.", courses: ids(...CORE_COURSES, 6, 12, 3, 13), gap: "la validation des méthodes analytiques et la stabilité" },
  { id: "operations", title: "AQ opérationnelle", goal: "Assurer la qualité sur le terrain.", courses: ids(...CORE_COURSES, 10, 3, 9, 14), gap: "la revue de dossier de lot" },
  { id: "sterile", title: "Production stérile", goal: "Maîtriser la contamination et l'aseptique.", courses: ids(...CORE_COURSES, 9, 12, 17, 3), gap: "la stérilisation et la simulation aseptique" },
  { id: "suppliers", title: "AQ fournisseurs et sous-traitance", goal: "Évaluer et suivre les partenaires.", courses: ids(...CORE_COURSES, 11, 21, 7, 14) },
  { id: "gdp", title: "Distribution (GDP)", goal: "Protéger la qualité pendant la distribution.", courses: ids(...CORE_COURSES, 8, 19, 11), gap: "la chaîne du froid" },
  { id: "data", title: "Intégrité des données et CSV", goal: "Fiabiliser les données et les systèmes.", courses: ids(...CORE_COURSES, 13, 7, 3), gap: "des approfondissements en validation des systèmes informatisés" },
  { id: "manager", title: "Responsable qualité", goal: "Piloter le système qualité.", courses: ids(...CORE_COURSES, 20, 7, 14, 21), gap: "la revue de direction et les indicateurs qualité" },
  { id: "release", title: "Libération des lots", goal: "Comprendre les éléments d'une décision de libération. Ne qualifie pas une Personne Qualifiée ni un pharmacien responsable.", courses: ids(...CORE_COURSES, 10, 6, 3, 19), gap: "des approfondissements sur la libération et la certification des lots" },
  { id: "expert", title: "Expert AQ", goal: "Couvrir l'ensemble des formations.", courses: ids(...CORE_COURSES, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17, 18, 19, 20, 21, 22) }
]);

const esc = value => String(value ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Une formation est terminée si toutes ses leçons sont faites et la dernière évaluation réussie. */
export function pathProgress(path, courses, progress) {
  const steps = path.courses.map(id => courses.find(course => course.id === id)).filter(Boolean).map(course => {
    const record = progress[course.id] || {};
    const lessons = course.lessons || [];
    const complete = lessons.length > 0 && lessons.every(l => record.completedLessons?.includes(l.id)) && Boolean(record.quizResults?.at(-1)?.passed);
    const started = Boolean(record.completedLessons?.length || record.quizResults?.length);
    return { id: course.id, title: course.title.replace(/^\d+\s*—\s*/, ""), status: complete ? "done" : started ? "doing" : "todo" };
  });
  const done = steps.filter(step => step.status === "done").length;
  return { steps, done, total: steps.length, percent: steps.length ? Math.round(done / steps.length * 100) : 0 };
}

const FAMILIES = Object.freeze({
  "Essentiels": ["onboarding", "expert"],
  "Système qualité": ["deviations", "auditor", "data", "manager"],
  "Production et validation": ["validation", "operations", "sterile", "release"],
  "Laboratoire": ["qc"],
  "Approvisionnement": ["suppliers", "gdp"]
});
export const familyOf = id => Object.keys(FAMILIES).find(name => FAMILIES[name].includes(id)) || "";
const plain = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

/** Recherche dans les cartes déjà affichées, sans tenir compte des accents. */
export function mountSearch(content) {
  const cards = [...content.querySelectorAll(".qxa-course-card")];
  if (!cards.length) return;
  const box = content.ownerDocument.createElement("div");
  box.className = "qxa-search";
  box.innerHTML = '<input type="search" placeholder="Rechercher une formation…" aria-label="Rechercher une formation"><span role="status"></span>';
  cards[0].parentElement.before(box);
  box.querySelector("input").addEventListener("input", event => {
    const query = plain(event.target.value.trim());
    cards.forEach(card => { card.hidden = !plain(card.textContent).includes(query); });
    box.querySelector("[role=status]").textContent = cards.filter(card => !card.hidden).length + " formation(s)";
  });
}

export function mountPaths(content, store, allowedIds = null) {
  const courses = store.listCourses(), progress = store.getProgress();
  const allowed = id => !allowedIds || allowedIds.includes(id);
  const labels = { done: "Terminée", doing: "En cours", todo: "À démarrer" };
  content.innerHTML = `<div class="qxa-section-heading"><div><span class="qxa-eyebrow">OBJECTIF MÉTIER</span><h2>Parcours métiers</h2><p>Une formation commune à plusieurs parcours n'est à suivre qu'une fois. Entraînement uniquement : aucun parcours ne vaut habilitation.</p></div></div><div class="qxa-skill-filters">${["", ...Object.keys(FAMILIES)].map(name => `<button type="button" data-family="${name}" aria-pressed="${!name}">${name || "Tous"}</button>`).join("")}</div>` +
    LEARNING_PATHS.map(path => {
      const p = pathProgress(path, courses, progress);
      const next = p.steps.find(step => step.status !== "done" && allowed(step.id));
      return `<article class="qxa-path" data-group="${familyOf(path.id)}"><h3>${esc(path.title)}</h3><p>${esc(path.goal)}</p>${path.gap ? `<p><small>Couverture partielle. À ajouter : ${esc(path.gap)}.</small></p>` : ""}
        <div class="qxa-bar" role="progressbar" aria-label="Progression" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${p.percent}"><span style="width:${p.percent}%"></span></div>
        <p>${p.done}/${p.total} formations terminées</p>
        ${next ? `<button type="button" class="qxa-primary" data-course="${esc(next.id)}" data-path="${path.id}">${p.steps.some(s => s.status !== "todo") ? "Reprendre" : "Commencer"} →</button>` : ""}
        <details><summary>Voir les étapes</summary><ol class="qxa-timeline">${p.steps.map(step => `<li class="${step.status}">${allowed(step.id) ? `<button type="button" data-course="${esc(step.id)}" data-path="${path.id}">${esc(step.title)}</button>` : `<span>${esc(step.title)} (non affectée)</span>`}<small>${labels[step.status]}</small></li>`).join("")}</ol></details></article>`;
    }).join("");
  content.querySelectorAll("[data-family]").forEach(button => button.addEventListener("click", () => {
    const family = button.dataset.family;
    content.querySelectorAll("[data-family]").forEach(other => other.setAttribute("aria-pressed", String(other === button)));
    content.querySelectorAll(".qxa-path").forEach(card => { card.hidden = Boolean(family) && card.dataset.group !== family; });
  }));
}

/** Enchaîne les formations d'un parcours : barre en haut de page et bouton « suivante » en bas. */
export function mountPathBar(content, store, pathId, courseId, allowedIds = null) {
  const path = LEARNING_PATHS.find(item => item.id === pathId);
  if (!path) return;
  const p = pathProgress(path, store.listCourses(), store.getProgress());
  const steps = p.steps.filter(step => !allowedIds || allowedIds.includes(step.id));
  const index = steps.findIndex(step => step.id === courseId);
  if (index < 0) return;
  const link = (step, label, style) => step ? `<button type="button" class="${style}" data-course="${esc(step.id)}" data-path="${path.id}">${label}</button>` : "";
  const previous = link(steps[index - 1], "← Formation précédente", "qxa-secondary");
  const next = link(steps[index + 1], "Formation suivante →", "qxa-primary");
  const back = '<button type="button" class="qxa-secondary" data-view="paths">Tous les parcours métiers</button>';
  content.insertAdjacentHTML("afterbegin", `<nav class="qxa-pathbar qxa-enter" aria-label="Parcours ${esc(path.title)}"><b>${esc(path.title)} · Formation ${index + 1}/${steps.length}</b>
    <div class="qxa-dots">${steps.map((step, i) => `<button type="button" data-course="${esc(step.id)}" data-path="${path.id}" class="${step.status === "done" ? "done" : ""}" aria-current="${i === index}" title="${esc(step.title)}" aria-label="Formation ${i + 1} : ${esc(step.title)}">${step.status === "done" ? "✓" : i + 1}</button>`).join("")}</div>
    <p>${previous} ${next} ${back}</p></nav>`);
  content.insertAdjacentHTML("beforeend", `<nav class="qxa-pathbar" aria-label="Suite du parcours">${next || "<p>Dernière formation de ce parcours.</p>"} ${back}</nav>`);
}