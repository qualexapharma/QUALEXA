/**
 * QUALEXA ACADEMIE — notes collaboratives sous les leçons.
 * V1.21.0 — prototype local uniquement : la synchronisation multi-comptes
 * exige une API CORE autorisée. Ne pas présenter ces notes comme partagées.
 */
const KEY = "qualexa.academie.lesson-notes.local.v1";
const clean = value => String(value ?? "").trim().slice(0, 3000);
const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function read(storage) {
  try { const value = JSON.parse(storage.getItem(KEY) || "{}"); return value && typeof value === "object" && !Array.isArray(value) ? value : {}; }
  catch { return {}; }
}
export function mountLessonNotes(container, { courseId, lessonId, user }) {
  const storage = (() => { try { return globalThis.localStorage; } catch { return null; } })();
  const authorId = String(user?.id || "").slice(0, 80);
  const authorName = clean(user?.full_name || user?.name || user?.username || authorId).slice(0, 100);
  const button = container.querySelector('[data-lesson-notes="' + CSS.escape(lessonId) + '"]');
  if (!button || !authorId) return;
  const key = courseId + ":" + lessonId;
  const getNotes = () => storage ? (Array.isArray(read(storage)[key]) ? read(storage)[key] : []) : [];
  const save = notes => { if (storage) { try { storage.setItem(KEY, JSON.stringify({ ...read(storage), [key]: notes })); } catch { /* Le navigateur peut refuser le stockage ; aucune persistance ne doit être simulée. */ } } };
  const open = () => {
    let panel = container.querySelector(".qxa-notes-popover");
    if (panel) panel.remove();
    panel = container.ownerDocument.createElement("section");
    panel.className = "qxa-notes-popover";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-label", "Notes de la leçon");
    const render = () => {
      const notes = getNotes();
      panel.innerHTML = '<header><div><span class="qxa-eyebrow">ÉCHANGES PÉDAGOGIQUES</span><h3>Notes de la leçon</h3></div><button type="button" class="qxa-notes-close" aria-label="Fermer">×</button></header>' +
        '<p class="qxa-notes-local-warning">Prototype local : les notes sont visibles uniquement dans ce navigateur. Le partage entre apprenants sera activé avec le service sécurisé QUALEXA CORE.</p>' +
        '<div class="qxa-notes-list">' + (notes.map(note => '<article class="qxa-note"><b>' + esc(note.authorName) + '</b><time>' + esc(new Date(note.createdAt).toLocaleString("fr-FR")) + '</time><p>' + esc(note.body) + '</p>' +
          (note.replies || []).map(reply => '<div class="qxa-note-reply"><b>' + esc(reply.authorName) + '</b><time>' + esc(new Date(reply.createdAt).toLocaleString("fr-FR")) + '</time><p>' + esc(reply.body) + '</p></div>').join("") +
          '<form data-note-reply="' + esc(note.id) + '"><label>Répondre à cette note<textarea name="body" rows="2" maxlength="3000" required></textarea></label><button type="submit" class="qxa-secondary">Répondre</button></form></article>').join("") || '<p class="qxa-empty">Aucune note pour cette leçon. Sois le premier à contribuer.</p>') + '</div>' +
        '<form class="qxa-note-compose" data-note-compose><label>Ajouter une note<textarea name="body" rows="3" maxlength="3000" required placeholder="Partage une remarque, une question ou une ressource utile…"></textarea></label><button type="submit" class="qxa-primary">Publier ma note</button></form>' +
        '<button type="button" class="qxa-secondary qxa-core-contact" disabled title="Disponible après intégration du service de messagerie CORE">Contacter cet apprenant via CORE · bientôt disponible</button>';
    };
    render();
    container.append(panel);
    panel.addEventListener("click", event => {
      if (event.target.closest(".qxa-notes-close")) { panel.remove(); button.focus(); }
    });
    panel.addEventListener("submit", event => {
      const form = event.target;
      if (!form.matches("[data-note-compose],[data-note-reply]")) return;
      event.preventDefault();
      const body = clean(new FormData(form).get("body"));
      if (!body) return;
      const notes = getNotes();
      if (form.matches("[data-note-compose]")) notes.push({ id: "note-" + Date.now().toString(36), authorId, authorName, body, createdAt: new Date().toISOString(), replies: [] });
      else {
        const note = notes.find(item => item.id === form.dataset.noteReply);
        if (!note) return;
        note.replies = Array.isArray(note.replies) ? note.replies : [];
        note.replies.push({ authorId, authorName, body, createdAt: new Date().toISOString() });
      }
      save(notes);
      render();
    });
    panel.querySelector(".qxa-notes-close").focus();
  };
  button.addEventListener("click", open);
  const count = getNotes().length;
  button.setAttribute("aria-label", "Afficher les notes de cette leçon" + (count ? " (" + count + ")" : ""));
  button.title = "Notes de la leçon";
}
