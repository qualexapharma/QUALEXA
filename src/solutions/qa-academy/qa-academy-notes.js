/**
 * QUALEXA ACADEMIE — espace d'échanges pédagogiques par leçon.
 * V1.22.0 : idées, questions, expériences, ressources, réponses et signalements.
 *
 * IMPORTANT : stockage local de développement uniquement. Les données ne sont
 * pas partagées entre apprenants. Le partage, la modération et la messagerie
 * nécessitent des API CORE côté serveur avec authentification et autorisations.
 */
const KEY = "qualexa.academie.lesson-notes.local.v1";
const REPORTS_KEY = "qualexa.academie.lesson-discussion-reports.local.v1";
const TYPES = Object.freeze({
  idea: "Idée",
  question: "Question",
  experience: "Expérience",
  resource: "Ressource"
});
const clean = (value, limit = 3000) => String(value ?? "").trim().slice(0, limit);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function read(storage, key) {
  try {
    const value = JSON.parse(storage?.getItem(key) || "[]");
    return Array.isArray(value) ? value : [];
  } catch { return []; }
}
function write(storage, key, value) {
  if (!storage) return false;
  try { storage.setItem(key, JSON.stringify(value)); return true; }
  catch { return false; }
}
export function mountLessonNotes(container, { courseId, lessonId, user }) {
  let storage = null;
  try { storage = globalThis.localStorage; } catch { /* stockage indisponible */ }
  const authorId = clean(user?.id, 80);
  const authorName = clean(user?.full_name || user?.name || user?.username || authorId, 100);
  const button = [...container.querySelectorAll("[data-lesson-notes]")]
    .find(candidate => candidate.dataset.lessonNotes === String(lessonId));
  if (!button || !authorId) return;
  const getNotes = () => read(storage, KEY).filter(note => note && note.courseId === courseId && note.lessonId === lessonId && !note.hidden);
  const open = () => {
    container.querySelector(".qxa-notes-popover")?.remove();
    const panel = container.ownerDocument.createElement("section");
    panel.className = "qxa-notes-popover";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "false");
    panel.setAttribute("aria-label", "Espace d'échanges pédagogiques");
    panel.innerHTML = '<header class="qxa-discussion-head"><div><span class="qxa-eyebrow">APPRENTISSAGE COLLABORATIF</span><h3>Échanges entre apprenants</h3><p>Partage tes idées, pose tes questions et enrichis la leçon avec les autres.</p></div><button type="button" class="qxa-notes-close" aria-label="Fermer">×</button></header>' +
      '<p class="qxa-notes-local-warning"><b>Mode développement :</b> les contributions sont enregistrées dans ce navigateur uniquement. Elles ne sont pas encore visibles par les autres comptes. Le partage réel sera assuré par QUALEXA CORE.</p>' +
      '<div class="qxa-discussion-toolbar"><label>Afficher<select data-discussion-filter><option value="all">Tous les échanges</option><option value="idea">Idées</option><option value="question">Questions</option><option value="experience">Expériences</option><option value="resource">Ressources</option></select></label><span data-discussion-count aria-live="polite"></span></div>' +
      '<div class="qxa-notes-list" data-discussion-list></div>' +
      '<form class="qxa-note-compose" data-note-compose><h4>Proposer une contribution</h4><label>Type de contribution<select name="type" required><option value="idea">💡 Partager une idée</option><option value="question">❓ Poser une question</option><option value="experience">🧪 Partager une expérience</option><option value="resource">📚 Proposer une ressource</option></select></label><label>Ton message<textarea name="body" rows="4" maxlength="3000" required placeholder="Que souhaites-tu partager avec les autres apprenants ?"></textarea></label><button type="submit" class="qxa-primary">Publier dans les échanges</button><p class="qxa-discussion-status" aria-live="polite"></p></form>' +
      '<p class="qxa-discussion-footer">Respecte les autres participants : pas de données personnelles, confidentielles ou d'informations sensibles d'entreprise.</p>';
    const list = panel.querySelector("[data-discussion-list]");
    const render = () => {
      const filter = panel.querySelector("[data-discussion-filter]").value;
      const notes = getNotes().filter(note => filter === "all" || (note.type || "idea") === filter);
      panel.querySelector("[data-discussion-count]").textContent = notes.length + " contribution(s)";
      list.innerHTML = notes.length ? notes.map(note => {
        const type = TYPES[note.type] || "Idée";
        const replies = Array.isArray(note.replies) ? note.replies : [];
        return '<article class="qxa-note" data-note-id="' + esc(note.id) + '"><div class="qxa-note-meta"><span class="qxa-note-kind qxa-note-kind-' + esc(note.type || "idea") + '">' + esc(type) + '</span><time>' + esc(new Date(note.createdAt).toLocaleString("fr-FR")) + '</time></div><div class="qxa-note-author"><b>' + esc(note.authorName) + '</b><button type="button" class="qxa-profile-link" disabled title="Profil et contact disponibles après intégration de QUALEXA CORE">Profil CORE · bientôt</button></div><p class="qxa-note-body">' + esc(note.body) + '</p><div class="qxa-note-actions"><span>' + replies.length + ' réponse(s)</span><button type="button" class="qxa-report-note" data-report-note="' + esc(note.id) + '">Signaler</button></div>' +
          '<div class="qxa-note-replies">' + replies.map(reply => '<div class="qxa-note-reply"><div><b>' + esc(reply.authorName) + '</b><time>' + esc(new Date(reply.createdAt).toLocaleString("fr-FR")) + '</time></div><p>' + esc(reply.body) + '</p></div>').join("") + '</div>' +
          '<form class="qxa-note-reply-form" data-note-reply="' + esc(note.id) + '"><label>Répondre à cette contribution<textarea name="body" rows="2" maxlength="3000" required placeholder="Ajouter une réponse constructive…"></textarea></label><button type="submit" class="qxa-secondary">Répondre</button></form></article>';
      }).join("") : '<p class="qxa-empty">Aucune contribution dans cette catégorie pour le moment. Lance la discussion !</p>';
    };
    render();
    container.append(panel);
    panel.querySelector("[data-discussion-filter]").addEventListener("change", render);
    panel.addEventListener("click", event => {
      if (event.target.closest(".qxa-notes-close")) { panel.remove(); button.focus(); return; }
      const reportButton = event.target.closest("[data-report-note]");
      if (reportButton) {
        const reports = read(storage, REPORTS_KEY);
        if (reports.some(report => report.noteId === reportButton.dataset.reportNote && report.reporterId === authorId)) {
          panel.querySelector(".qxa-discussion-status")?.replaceChildren(container.ownerDocument.createTextNode("Tu as déjà signalé cette contribution sur cet appareil."));
          return;
        }
        reports.push({ noteId: reportButton.dataset.reportNote, reporterId: authorId, reportedAt: new Date().toISOString(), status: "local-only" });
        const saved = write(storage, REPORTS_KEY, reports);
        panel.querySelector(".qxa-discussion-status")?.replaceChildren(container.ownerDocument.createTextNode(saved ? "Signalement enregistré localement. Il ne sera pas transmis à un modérateur dans cette version." : "Stockage indisponible : signalement non enregistré."));
      }
    });
    panel.addEventListener("submit", event => {
      const form = event.target;
      if (!form.matches("[data-note-compose],[data-note-reply]")) return;
      event.preventDefault();
      const body = clean(new FormData(form).get("body"));
      if (!body) return;
      const notes = read(storage, KEY);
      if (form.matches("[data-note-compose]")) {
        notes.push({ id: "discussion-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,7), courseId, lessonId, type: TYPES[form.elements.type.value] ? form.elements.type.value : "idea", authorId, authorName, body, createdAt: new Date().toISOString(), replies: [], hidden: false });
      } else {
        const note = notes.find(item => item.id === form.dataset.noteReply && item.courseId === courseId && item.lessonId === lessonId && !item.hidden);
        if (!note) return;
        note.replies = Array.isArray(note.replies) ? note.replies : [];
        note.replies.push({ authorId, authorName, body, createdAt: new Date().toISOString() });
      }
      const saved = write(storage, KEY, notes);
      const status = panel.querySelector(".qxa-discussion-status");
      status.textContent = saved ? "Contribution enregistrée localement." : "Stockage indisponible : contribution non enregistrée.";
      if (saved) render();
      form.reset();
    });
    panel.querySelector(".qxa-notes-close").focus();
    panel.addEventListener("keydown", event => {
      if (event.key === "Escape") { panel.remove(); button.focus(); }
    });
  };
  button.addEventListener("click", open);
  const count = getNotes().length;
  button.setAttribute("aria-label", "Ouvrir les échanges de cette leçon" + (count ? " (" + count + ")" : ""));
  button.title = "Échanges entre apprenants";
}
