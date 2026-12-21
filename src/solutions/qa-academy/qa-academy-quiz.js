/** Présente le quiz existant une question à la fois ; la notation reste celle du store. */
export function enhanceQuiz(container) {
  const form = container.querySelector("form[data-quiz-form]");
  if (!form) return;
  const questions = [...form.querySelectorAll("fieldset")];
  if (questions.length < 2) return;
  const doc = form.ownerDocument;
  const nav = doc.createElement("div");
  nav.className = "qxa-quiz-nav";
  nav.innerHTML = '<button type="button" class="qxa-secondary" data-prev>← Précédente</button><span role="status"></span><button type="button" class="qxa-secondary" data-next-q>Suivante →</button>';
  form.prepend(nav);
  // La validation native ne peut pas pointer un champ masqué : elle est faite ici.
  form.noValidate = true;
  const submit = form.querySelector('[type="submit"], button:not([type])');
  const status = nav.querySelector("[role=status]");
  const answered = question => Boolean(question.querySelector("input:checked"));
  let current = 0;
  function show(index, message = "") {
    current = Math.max(0, Math.min(questions.length - 1, index));
    questions.forEach((question, i) => { question.hidden = i !== current; });
    questions[current].classList.add("qxa-enter");
    nav.querySelector("[data-prev]").disabled = current === 0;
    nav.querySelector("[data-next-q]").disabled = current === questions.length - 1;
    status.textContent = message || `Question ${current + 1}/${questions.length} · ${questions.filter(answered).length} répondue(s)`;
    if (submit) submit.hidden = current !== questions.length - 1 && !questions.every(answered);
  }
  nav.addEventListener("click", event => {
    if (event.target.closest("[data-prev]")) show(current - 1);
    else if (event.target.closest("[data-next-q]")) show(current + 1);
  });
  form.addEventListener("change", () => show(current));
  // Intercepté avant le gestionnaire délégué du module : aucune tentative incomplète n'est notée.
  form.addEventListener("submit", event => {
    const missing = questions.findIndex(question => !answered(question));
    if (missing < 0) return;
    event.preventDefault();
    event.stopPropagation();
    show(missing, `Répondez à la question ${missing + 1} avant de valider.`);
  });
  show(0);
}