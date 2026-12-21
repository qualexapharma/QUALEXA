/**
 * Exercices interactifs (V1.9.0). Données fictives et formatives ; progression conservée localement (non GxP).
 * La correction n'est affichée qu'après soumission d'une réponse.
 */
export const QUIZ_EXPLANATIONS = {
  "Qu’est-ce qui distingue un OOT d’un OOS ?": "Un OOS sort de la spécification ; un OOT rompt avec la tendance, parfois sans dépasser de limite.",
  "Une répétition d’analyse après OOS doit être :": "Répéter jusqu’à obtenir un résultat conforme ne démontre pas que le premier résultat était faux.",
  "Quel est le défaut d’une conclusion « erreur humaine » sans autre analyse ?": "Sans examen de la méthode, du poste et de l’organisation, la récurrence reste probable.",
  "Quel élément démontre le mieux l’efficacité d’une CAPA ?": "La clôture des actions prouve leur réalisation, pas leur effet."
};

export const EXERCISES = Object.freeze({
  "academoe-aq-03": [
    { type: "choice", title: "Décision 1 — Détection",
      prompt: "Cas fictif : le lot F-001 présente un rendement très inférieur à l'historique, mais dans la plage interne. Que faites-vous d'abord ?",
      options: [
        ["Clore sans suite, la limite étant respectée", false, "Le respect d'une limite n'explique pas un comportement inhabituel. Le signal doit être évalué."],
        ["Enregistrer le signal, préserver les preuves et évaluer l'impact", true, "Les faits sont figés tôt et le niveau d'investigation découle de l'évaluation."],
        ["Rejeter le lot immédiatement", false, "La décision sur le lot vient après l'évaluation ; aucun défaut n'est encore établi."]] },
    { type: "choice", title: "Décision 2 — Étendue",
      prompt: "Un raccord usé est constaté sur la ligne. Quelle suite est la plus solide ?",
      options: [
        ["Retenir le raccord comme cause racine et clore", false, "Une observation est une hypothèse tant que le lien avec la perte n'est pas démontré."],
        ["Tester le lien avec la perte et vérifier les autres lots passés sur la ligne", true, "On confirme la cause par des preuves et on délimite les lots exposés."],
        ["Former à nouveau tous les opérateurs", false, "Rien dans les faits ne désigne une cause humaine."]] },
    { type: "multi", title: "Confinement", prompt: "Cochez toutes les actions immédiates pertinentes.",
      options: [["Mettre le lot F-001 en quarantaine", true], ["Préserver les enregistrements et le raccord", true], ["Ajuster le rendement au dossier de lot", false], ["Identifier les lots passés sur la ligne", true]],
      explanation: "On protège le produit, les preuves et l'étendue. Modifier une donnée pour masquer l'écart porte atteinte à l'intégrité des données." },
    { type: "order", title: "Plan d'investigation", prompt: "Remettez les étapes dans un ordre logique.",
      items: ["Définir le problème et le périmètre", "Collecter les faits et la chronologie", "Formuler et tester les hypothèses", "Conclure sur les causes", "Définir les CAPA et leurs critères d'efficacité"],
      explanation: "Ordre pédagogique : les causes découlent d'hypothèses testées, et les CAPA découlent des causes. Une investigation réelle peut comporter des retours en arrière." },
    { type: "number", title: "Calcul — Efficacité d'une CAPA",
      prompt: "Données fictives : avant CAPA, 6 récurrences sur 120 lots ; après, 1 sur 80. Quelle est la réduction relative du taux, en % ?",
      answer: 75, tolerance: 0.1,
      explanation: "Taux avant 6/120 = 5 % ; après 1/80 = 1,25 % ; réduction (5 − 1,25)/5 = 75 %. Avec un critère prédéfini d'au moins 80 % (fictif), l'efficacité n'est pas démontrée." },
    { type: "text", title: "Réponse libre — Énoncé du problème",
      prompt: "Rédigez l'énoncé du problème pour le lot F-001, sans supposer de cause.",
      model: "Exemple : « À l'étape de remplissage, le lot F-001 présente un rendement nettement inférieur à la tendance historique, tout en restant dans la plage interne ; aucun défaut n'est confirmé à ce stade. » (étape fictive)",
      criteria: ["Le lot et l'étape sont identifiés", "L'écart à la tendance est décrit", "Aucune cause n'est présumée"] },
    { type: "sort", title: "Classement des actions", prompt: "Cas fictif : la cause est confirmée (raccord sans fréquence de remplacement). Glissez chaque action dans sa catégorie, ou utilisez la liste déroulante.",
      categories: ["Correction", "Action corrective", "Action préventive"],
      items: [["Remplacer le raccord usé constaté", 0], ["Ajouter ce raccord au plan de maintenance de la ligne pour éviter la récurrence", 1], ["Étendre la règle aux lignes similaires encore non affectées", 2], ["Compléter une mention manquante au dossier selon les règles documentaires", 0]],
      explanation: "Au sens de la terminologie ISO 9000, la correction traite l'écart constaté, l'action corrective sa cause, l'action préventive un écart potentiel. Vérifiez les définitions de votre procédure.", hint: "Demandez-vous si l'action vise l'écart, sa cause ou un risque potentiel." },
    { type: "sort", layout: "fishbone", title: "Ishikawa : rendement bas du lot F-001", prompt: "Cas fictif : placez chaque cause possible sur sa branche. Ce sont des hypothèses, pas des causes confirmées.",
      categories: ["Méthodes", "Main-d'œuvre", "Machines", "Matières", "Milieu", "Mesures"],
      items: [["Instruction de réglage du remplissage ambiguë", 0], ["Habilitation de l'opérateur au réglage non à jour", 1], ["Raccord usé sur la remplisseuse", 2], ["Viscosité de la matière première différente des lots précédents", 3], ["Température de la salle inhabituelle", 4], ["Balance de contrôle possiblement décalée", 5]],
      explanation: "Le diagramme organise les hypothèses. Aucune n'est retenue sans preuve.", hint: "Demandez-vous sur quoi porte la cause : la consigne, la personne, l'équipement, le produit, l'environnement ou la mesure." },
    { type: "multi", title: "Hypothèses à vérifier en priorité", prompt: "Faits fictifs : de la solution est retrouvée sous le raccord usé et la balance a été vérifiée conforme le matin même. Que vérifiez-vous en priorité ?",
      options: [["Quantifier la fuite au raccord et la comparer à la perte", true], ["Comparer les rendements des lots précédents avec l'usure du raccord", true], ["Former à nouveau tous les opérateurs", false], ["Remplacer la balance", false]],
      explanation: "Les faits orientent vers le raccord : on teste si la fuite explique la perte et depuis quand. Les autres branches restent ouvertes si elle ne l'explique pas." }
  ]
});

/** Ordre d'affichage aléatoire ; les valeurs d'origine restent utilisées pour noter. */
export function shuffledIndexes(length, random = Math.random) {
  const order = Array.from({ length }, (_, i) => i);
  for (let i = length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/** Retourne null si la réponse est absente ou invalide. */
export function evaluateExercise(exercise, value) {
  if (exercise.type === "multi") {
    if (!Array.isArray(value) || !value.length) return null;
    const correct = exercise.options.every((option, i) => option[1] === value.includes(i));
    return { correct, feedback: correct || !value.length ? exercise.explanation : "Sélection incomplète ou erronée. Revoyez chaque action au regard du produit, des preuves et de l'étendue." };
  }
  if (exercise.type === "sort") {
    if (!Array.isArray(value) || value.length !== exercise.items.length || value.some(v => !exercise.categories[v])) return null;
    const placed = value.filter((v, i) => v === exercise.items[i][1]).length;
    const correct = placed === value.length;
    return { correct, feedback: correct ? exercise.explanation : placed + " élément(s) sur " + value.length + " bien classé(s). " + exercise.hint };
  }
  if (exercise.type === "order") {
    if (!Array.isArray(value) || value.length !== exercise.items.length) return null;
    const placed = value.filter((item, i) => item === i).length;
    const correct = placed === value.length;
    return { correct, feedback: correct ? exercise.explanation : placed + " étape(s) sur " + value.length + " à la bonne place." };
  }
  const raw = String(value ?? "").trim();
  if (!raw) return null;
  if (exercise.type === "choice") {
    const option = exercise.options[Number(raw)];
    return option ? { correct: option[1], feedback: option[2] } : null;
  }
  if (exercise.type === "number") {
    const number = Number(raw.replace(",", ".").replace("%", ""));
    if (!Number.isFinite(number)) return null;
    const correct = Math.abs(number - exercise.answer) <= exercise.tolerance;
    return { correct, feedback: correct ? exercise.explanation : "Indice : calculez d'abord le taux avant et le taux après, puis rapportez l'écart au taux initial." };
  }
  // Réponse libre : pas de notation automatique, auto-évaluation guidée.
  return { correct: null, feedback: "Corrigé type : " + exercise.model };
}

/** Score sur le premier essai des questions notées ; les réponses libres sont exclues. */
export function summarize(list, state) {
  const graded = list.map((ex, i) => [ex, state[i]]).filter(([ex]) => ex.type !== "text");
  return { done: list.filter((_, i) => state[i]).length, total: list.length,
    score: graded.filter(([, s]) => s?.first).length, graded: graded.length };
}

/** Indices des étapes notées à retravailler (non réussies au premier essai). */
export function stepsToReview(list, state) {
  return list.map((_, i) => i).filter(i => list[i].type !== "text" && state[i] && !state[i].first);
}

const esc = value => String(value).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** Simulation par étapes : l'étape suivante s'ouvre après une réponse à la précédente. */
export function mountExercises(container, courseId, store) {
  const list = EXERCISES[courseId];
  if (!list) return;
  const key = courseId + "-sim";
  let state = {};
  try { state = JSON.parse(store.getCourseCaseResponse(key).answers?.state || "{}"); } catch { state = {}; }
  const orders = {}, drafts = {};
  let current = Math.min(summarize(list, state).done, list.length - 1);
  const section = container.ownerDocument.createElement("section");
  section.className = "qxa-course-extras qxa-sim";
  container.append(section);

  let fx = "step", report = false, shown = 0;
  const save = () => store.saveCourseCaseResponse(key, { state: JSON.stringify(state) });
  function field(ex, value) {
    if (ex.type === "number") return `<input name="v" inputmode="decimal" aria-label="${esc(ex.title)}" value="${esc(value ?? "")}">`;
    if (ex.type === "text") return `<textarea name="v" rows="4" maxlength="1000" aria-label="${esc(ex.title)}">${esc(value ?? "")}</textarea>`;
    if (ex.type === "order") return "<ol>" + orders[current].map((item, pos) => `<li data-pos="${pos}"><i class="qxa-grip" data-drag="${pos}" aria-hidden="true">⠿</i><span>${esc(ex.items[item])}</span><button type="button" data-move="${pos},-1" aria-label="Monter">↑</button><button type="button" data-move="${pos},1" aria-label="Descendre">↓</button></li>`).join("") + "</ol>";
    if (ex.type === "sort") {
      const draft = drafts[current] ||= value ? [...value] : ex.items.map(() => -1);
      orders[current] ||= shuffledIndexes(ex.items.length);
      const chip = i => `<div class="qxa-chip"><i class="qxa-grip" data-drag="${i}" aria-hidden="true">⠿</i><span>${esc(ex.items[i][0])}</span><select data-item="${i}" aria-label="Catégorie : ${esc(ex.items[i][0])}">${["À classer", ...ex.categories].map((name, c) => `<option value="${c - 1}" ${draft[i] === c - 1 ? "selected" : ""}>${esc(name)}</option>`).join("")}</select></div>`;
      return (ex.layout === "fishbone" ? '<p class="qxa-head">Effet : rendement bas →</p>' : "") + `<div class="qxa-zones ${ex.layout || ""}">` + ["À classer", ...ex.categories].map((name, c) => `<div class="qxa-zone" data-zone="${c - 1}"><b>${esc(name)}</b>${orders[current].filter(i => draft[i] === c - 1).map(chip).join("")}</div>`).join("") + "</div>";
    }
    orders[current] ||= shuffledIndexes(ex.options.length);
    const type = ex.type === "multi" ? "checkbox" : "radio";
    return orders[current].map(k => `<label class="qxa-option"><input type="${type}" name="v" value="${k}" ${[].concat(value ?? []).map(String).includes(String(k)) ? "checked" : ""}> ${esc(ex.options[k][0])}</label>`).join("");
  }
  function renderReport() {
    const sum = summarize(list, state), percent = Math.round(sum.score / sum.graded * 100);
    const review = stepsToReview(list, state);
    section.innerHTML = `<div class="qxa-enter qxa-report"><h3 tabindex="-1">Bilan de la simulation</h3>
      <svg viewBox="0 0 120 120" role="img" aria-label="Score au premier essai : ${percent} %"><circle cx="60" cy="60" r="50"/><circle class="qxa-ring" cx="60" cy="60" r="50" pathLength="100" style="--score:${percent}"/><text x="60" y="68" text-anchor="middle">${percent}%</text></svg>
      <p>${sum.score} étape(s) notée(s) sur ${sum.graded} réussie(s) au premier essai. La réponse libre n'est pas notée.</p>
      ${review.length ? "<p>À retravailler :</p>" + review.map(i => `<button type="button" class="qxa-secondary" data-step="${i}">${i + 1}. ${esc(list[i].title)}</button>`).join(" ") : "<p>Toutes les étapes notées sont réussies au premier essai.</p>"}
      <p><button type="button" class="qxa-primary" data-reset>Recommencer</button></p></div>`;
    section.querySelector("h3").focus();
  }
  function render() {
    if (report) return renderReport();
    const ex = list[current], saved = state[current], sum = summarize(list, state);
    if (ex.type === "order" && !orders[current]) {
      orders[current] = saved?.v ? [...saved.v] : shuffledIndexes(ex.items.length);
      if (!saved && orders[current].every((item, i) => item === i)) orders[current].reverse();
    }
    const result = saved ? evaluateExercise(ex, saved.v) : null;
    const tone = !result ? "" : result.correct === false ? "ko" : "ok";
    section.innerHTML = `<h3>Simulation : lot F-001 (cas fictif)</h3>
      <div class="qxa-bar" role="progressbar" aria-label="Progression" aria-valuemin="0" aria-valuemax="${sum.total}" aria-valuenow="${sum.done}"><span style="--from:${shown}%;width:${sum.done / sum.total * 100}%"></span></div>
      <p>${sum.done}/${sum.total} étapes · ${sum.score}/${sum.graded} réussies au premier essai</p>
      <nav>${list.map((item, i) => `<button type="button" data-step="${i}" ${i > sum.done ? "disabled" : ""} ${i === current ? 'aria-current="step"' : ""} title="${esc(item.title)}">${i + 1}${state[i] ? " ✓" : ""}</button>`).join("")}</nav>
      <div class="${fx === "step" ? "qxa-enter" : ""}"><h4>${esc(ex.title)}</h4><p>${esc(ex.prompt)}</p>${field(ex, saved?.v)}
      <div class="qxa-feedback ${tone} ${fx === "check" ? "qxa-pop" : ""}" role="status">${result ? (result.correct === null ? "" : result.correct ? "Correct. " : "À revoir. ") + esc(result.feedback) : ""}</div>
      ${result && ex.criteria ? "<p>Auto-évaluation :</p>" + ex.criteria.map(c => `<label class="qxa-option"><input type="checkbox"> ${esc(c)}</label>`).join("") : ""}
      <p><button type="button" class="qxa-primary" data-check>Valider</button>
      ${saved && current < list.length - 1 ? '<button type="button" class="qxa-secondary" data-next>Étape suivante →</button>' : ""}
      <button type="button" class="qxa-secondary" data-reset>Recommencer</button>
      ${sum.done === sum.total ? '<button type="button" class="qxa-primary" data-report>Voir le bilan</button>' : ""}</p></div>
      <small>Entraînement formatif. Réponses conservées dans ce navigateur uniquement.</small>`;
    shown = sum.done / sum.total * 100;
    fx = "";
  }
  section.addEventListener("click", event => {
    const button = event.target.closest("button");
    if (!button) return;
    const ex = list[current];
    if (button.dataset.move) {
      const [pos, delta] = button.dataset.move.split(",").map(Number), order = orders[current];
      if (order[pos + delta] === undefined) return;
      [order[pos], order[pos + delta]] = [order[pos + delta], order[pos]];
      const items = section.querySelector("ol");
      const li = items.children[pos];
      items.insertBefore(li, delta < 0 ? items.children[pos - 1] : items.children[pos + 1].nextSibling);
      [...items.children].forEach((row, i) => row.querySelectorAll("button").forEach((b, j) => { b.dataset.move = i + "," + (j ? 1 : -1); }));
      section.querySelector("[role=status]").textContent = "Ordre modifié, à valider.";
      return;
    }
    if (button.hasAttribute("data-check")) {
      const checked = [...section.querySelectorAll("input[name=v]:checked")].map(input => Number(input.value));
      const value = ex.type === "sort" ? [...drafts[current]] : ex.type === "order" ? [...orders[current]] : ex.type === "multi" ? checked
        : ex.type === "choice" ? checked[0] : section.querySelector("[name=v]").value;
      const result = evaluateExercise(ex, value);
      if (!result) { section.querySelector("[role=status]").textContent = "Saisissez d'abord une réponse valide."; return; }
      state[current] = { v: value, first: state[current] ? state[current].first : result.correct === true };
      save();
      fx = "check";
    } else if (button.dataset.step) { current = Number(button.dataset.step); report = false; fx = "step"; }
    else if (button.hasAttribute("data-next")) { current += 1; fx = "step"; }
    else if (button.hasAttribute("data-report")) report = true;
    else if (button.hasAttribute("data-reset")) {
      state = {}; current = 0; report = false; fx = "step"; for (const cache of [orders, drafts]) Object.keys(cache).forEach(k => delete cache[k]); save();
    }
    render();
  });
  const redraw = message => { render(); section.querySelector("[role=status]").textContent = message; };
  const place = (item, category) => { drafts[current][item] = category; redraw("Classement modifié, à valider."); };
  section.addEventListener("change", event => {
    const select = event.target.closest("select[data-item]");
    if (select) place(Number(select.dataset.item), Number(select.value));
  });
  // Pointer Events : un même code pour la souris, le doigt et le stylet.
  let drag = null;
  const drop = () => { if (drag) { drag.row.style.transform = ""; drag.row.classList.remove("qxa-dragging"); drag = null; } };
  section.addEventListener("pointerdown", event => {
    const grip = event.target.closest("[data-drag]");
    if (!grip) return;
    event.preventDefault();
    try { grip.setPointerCapture(event.pointerId); } catch { /* capture indisponible : le dépôt reste possible */ }
    drag = { from: Number(grip.dataset.drag), row: grip.parentElement, x: event.clientX, y: event.clientY, scroll: section.ownerDocument.defaultView.scrollY };
    drag.row.classList.add("qxa-dragging");
  });
  section.addEventListener("pointermove", event => {
    if (!drag) return;
    // Défilement près des bords pour atteindre les zones hors écran.
    const view = section.ownerDocument.defaultView;
    if (event.clientY < 70) view.scrollBy(0, -18);
    else if (event.clientY > view.innerHeight - 70) view.scrollBy(0, 18);
    drag.row.style.transform = `translate(${event.clientX - drag.x}px,${event.clientY - drag.y + view.scrollY - drag.scroll}px)`;
  });
  section.addEventListener("pointercancel", drop);
  section.addEventListener("pointerup", event => {
    if (!drag) return;
    const { from } = drag;
    drop(); // avant la recherche, pour que la ligne déplacée revienne à sa place
    const target = section.ownerDocument.elementFromPoint(event.clientX, event.clientY);
    if (!target || !section.contains(target)) return;
    if (list[current].type === "sort") {
      const zone = target.closest("[data-zone]");
      if (zone) place(from, Number(zone.dataset.zone));
    } else {
      const row = target.closest("li[data-pos]");
      if (!row || Number(row.dataset.pos) === from) return;
      const [moved] = orders[current].splice(from, 1);
      orders[current].splice(Number(row.dataset.pos), 0, moved);
      redraw("Ordre modifié, à valider.");
    }
  });
  render();
}