/** Lecteur : une leçon à la fois. Après validation, le nouveau rendu ouvre la suivante à terminer. */
export function enhanceLessons(container) {
  const lessons = [...container.querySelectorAll(".qxa-lesson")];
  if (lessons.length < 2) return;
  const doc = container.ownerDocument;
  const done = lesson => Boolean(lesson.querySelector("[data-complete]")?.disabled);
  const nav = doc.createElement("div");
  nav.className = "qxa-player";
  nav.tabIndex = 0;
  nav.setAttribute("aria-label", "Lecteur de leçons, flèches gauche et droite");
  nav.innerHTML = `<div class="qxa-dots">${lessons.map((lesson, i) => `<button type="button" data-lesson-step="${i}" class="${done(lesson) ? "done" : ""}" aria-label="Leçon ${i + 1}${done(lesson) ? ", terminée" : ""}">${done(lesson) ? "✓" : i + 1}</button>`).join("")}</div>
    <p role="status"></p><button type="button" class="qxa-secondary" data-lesson-prev>← Précédente</button> <button type="button" class="qxa-secondary" data-lesson-next>Suivante →</button> <button type="button" class="qxa-secondary" data-lesson-all aria-pressed="false">Tout afficher</button>`;
  // La navigation reste sous le contenu pédagogique pour ne pas interrompre la lecture.\n  lessons.at(-1).closest(".qxa-chapter").after(nav);
  let current = Math.max(0, lessons.findIndex(lesson => !done(lesson))), all = false;
  function show(index) {
    current = Math.max(0, Math.min(lessons.length - 1, index));
    lessons.forEach((lesson, i) => { lesson.hidden = !all && i !== current; });
    container.querySelectorAll(".qxa-chapter").forEach(chapter => { chapter.hidden = !chapter.querySelector(".qxa-lesson:not([hidden])"); });
    lessons[current].classList.add("qxa-enter");
    nav.querySelectorAll("[data-lesson-step]").forEach((dot, i) => dot.setAttribute("aria-current", String(i === current)));
    const count = lessons.filter(done).length;
    nav.querySelector("[role=status]").textContent = count === lessons.length
      ? "Toutes les leçons sont terminées : passez au quiz."
      : `Leçon ${current + 1}/${lessons.length} · ${count} terminée(s)`;
    nav.querySelector("[data-lesson-prev]").disabled = current === 0;
    nav.querySelector("[data-lesson-next]").disabled = current === lessons.length - 1;
  }
  nav.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    if (button.hasAttribute("data-lesson-all")) {
      all = !all;
      button.setAttribute("aria-pressed", String(all));
      button.textContent = all ? "Une à la fois" : "Tout afficher";
      show(current);
    } else if (button.dataset.lessonStep) show(Number(button.dataset.lessonStep));
    else show(current + (button.hasAttribute("data-lesson-next") ? 1 : -1));
  });
  nav.addEventListener("keydown", event => {
    if (event.key === "ArrowRight") show(current + 1);
    else if (event.key === "ArrowLeft") show(current - 1);
  });
  show(current);
}