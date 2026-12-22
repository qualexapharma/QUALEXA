import { ACADEMIE_CURRICULUM } from "./academoe-curriculum.js";
import { mountExercises, shuffledIndexes, QUIZ_EXPLANATIONS } from "./qa-academy-exercises.js";
import { enhanceQuiz } from "./qa-academy-quiz.js";
import { enhanceLessons } from "./qa-academy-lessons.js";
import { mountCompetencies } from "./qa-academy-competencies.js";
import { mountPaths, mountSearch, mountPathBar } from "./qa-academy-paths.js";
import { mountLessonNotes } from "./qa-academy-notes.js";

/**
 * QUALEXA ACADEMIE — plateforme d'apprentissage en assurance qualité
 * et management de la qualité.
 * Version du module : 1.24.0
 *
 * Mode de développement : catalogue, contenus et progression sont stockés
 * localement dans le navigateur. Ce stockage n'est ni centralisé ni GMP-validé.
 * Les comptes et les accès restent ceux du portail QUALEXA / CORE.
 */
export const ACADEMIE_VERSION = "1.24.0";

const CATALOG_KEY = "qualexa.academoe.catalog.local.v1";
const PROGRESS_PREFIX = "qualexa.academoe.progress.local.v1:";
const CASE_KEY = "qualexa.academoe.case.local.v1";
const COURSE_CASE_PREFIX = "qualexa.academoe.course-case.local.v1:";
const ASSIGNMENTS_KEY = "qualexa.academoe.assignments.local.v1";

const STARTER_COURSES = ACADEMIE_CURRICULUM;

const clone = value => JSON.parse(JSON.stringify(value));
const text = value => String(value ?? "").trim();
const safeId = value => text(value).replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80);

/** Vérifie les champs indispensables d'un parcours avant sa sauvegarde locale. */
export function validateAcademyCourse(course) {
  if (!course || typeof course !== "object" || Array.isArray(course)) return false;
  return text(course.title).length >= 4 && text(course.domain).length >= 2 &&
    text(course.objective).length >= 10 && text(course.description).length >= 10;
}

/** Store local injectable pour les tests et le mode de développement mono-navigateur. */
export function createAcademyStore({ storage, userId }) {
  // Le navigateur peut bloquer l'accès au stockage (navigation privée,
  // sandbox, politique de sécurité ou quota). Le mode mémoire permet alors
  // d'ouvrir le module sans prétendre que les données sont persistantes.
  let persistentStorage = storage;
  if (!persistentStorage) {
    try { persistentStorage = globalThis.localStorage; } catch { persistentStorage = null; }
  }
  let persistenceAvailable = Boolean(persistentStorage &&
    typeof persistentStorage.getItem === "function" &&
    typeof persistentStorage.setItem === "function");
  const volatileData = new Map();
  const safeStorage = {
    getItem(key) {
      if (persistenceAvailable) {
        try { return persistentStorage.getItem(key); }
        catch { persistenceAvailable = false; }
      }
      return volatileData.has(key) ? volatileData.get(key) : null;
    },
    setItem(key, value) {
      if (persistenceAvailable) {
        try { persistentStorage.setItem(key, value); return; }
        catch { persistenceAvailable = false; }
      }
      volatileData.set(key, String(value));
    }
  };
  const learnerId = safeId(userId);
  if (!learnerId) throw new TypeError("ACADEMIE_USER_REQUIRED");
  const progressKey = PROGRESS_PREFIX + learnerId;

  function readJSON(key, fallback) {
    try {
      const value = safeStorage.getItem(key);
      return value ? JSON.parse(value) : clone(fallback);
    } catch {
      return clone(fallback);
    }
  }
  function writeJSON(key, value) {
    safeStorage.setItem(key, JSON.stringify(value));
    return value;
  }
  function getCatalog() {
    const existing = readJSON(CATALOG_KEY, null);
    if (Array.isArray(existing)) {
      // Migration non destructive : conserver les parcours structurés et
      // écarter uniquement les entrées nulles/non-objet qui feraient planter l'interface.
      const validExisting = existing
        .filter(course => course && typeof course === "object" && !Array.isArray(course) && typeof course.id === "string" && course.id.trim())
        .map(course => ({
          ...course,
          lessons: Array.isArray(course.lessons)
            ? course.lessons.filter(lesson => lesson && typeof lesson === "object" && !Array.isArray(lesson))
              // Répare les leçons décalées déjà enregistrées par la V1.8.0.
              .map(lesson => lesson.content === "undefined" ? { ...lesson, title: lesson.subchapter, content: lesson.title, subchapter: lesson.chapter } : lesson)
              .map(lesson => ({ ...lesson, resources: Array.isArray(lesson.resources) ? lesson.resources : [] }))
            : [],
          quiz: Array.isArray(course.quiz)
            ? course.quiz.filter(question => question && typeof question === "object" && !Array.isArray(question))
              .map(question => ({ ...question, choices: Array.isArray(question.choices) ? question.choices : [] }))
            : [],
          references: Array.isArray(course.references) ? course.references : [],
          outcomes: Array.isArray(course.outcomes) ? course.outcomes : [],
          caseStudy: course.caseStudy && typeof course.caseStudy === "object" && !Array.isArray(course.caseStudy)
            ? { ...course.caseStudy, tasks: Array.isArray(course.caseStudy.tasks) ? course.caseStudy.tasks : [] }
            : null
        }));
      const knownIds = new Set(validExisting.map(course => course.id));
      const missingCourses = STARTER_COURSES.filter(course => !knownIds.has(course.id));
      // Migration non destructive : conserver les champs métier des cours existants,
      // tout en normalisant les collections utilisées par les vues.
      if (validExisting.length !== existing.length || missingCourses.length ||
          validExisting.some((course, index) => JSON.stringify(course) !== JSON.stringify(existing[index]))) {
        return writeJSON(CATALOG_KEY, [...validExisting, ...clone(missingCourses)]);
      }
      return existing;
    }
    return writeJSON(CATALOG_KEY, clone(STARTER_COURSES));
  }
  function getProgress() {
    const value = readJSON(progressKey, {});
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  }
  return Object.freeze({
    get storageMode() { return persistenceAvailable ? "persistent" : "memory-only"; },
    listCourses({ includeDrafts = false } = {}) {
      return getCatalog().filter(course => includeDrafts || course.status === "published").map(clone);
    },
    getCourse(courseId) {
      const course = getCatalog().find(item => item.id === courseId);
      return course ? clone(course) : null;
    },
    saveCourse(input) {
      if (!validateAcademyCourse(input)) throw new TypeError("ACADEMIE_COURSE_INVALID");
      const catalog = getCatalog();
      const course = {
        id: safeId(input.id) || "course-" + Date.now().toString(36),
        title: text(input.title), domain: text(input.domain), level: text(input.level) || "Fondamental",
        duration: text(input.duration), objective: text(input.objective), description: text(input.description),
        passingScore: Number.isInteger(Number(input.passingScore)) && Number(input.passingScore) >= 50 && Number(input.passingScore) <= 100 ? Number(input.passingScore) : 70,
        status: input.status === "published" ? "published" : "draft",
        prerequisites: text(input.prerequisites),
        outcomes: Array.isArray(input.outcomes) ? clone(input.outcomes) : [],
        references: Array.isArray(input.references) ? clone(input.references) : [],
        caseStudy: input.caseStudy && typeof input.caseStudy === "object" ? clone(input.caseStudy) : null,
        lessons: Array.isArray(input.lessons) ? clone(input.lessons) : [],
        quiz: Array.isArray(input.quiz) ? clone(input.quiz) : []
      };
      const index = catalog.findIndex(item => item.id === course.id);
      if (index >= 0) catalog[index] = course; else catalog.push(course);
      writeJSON(CATALOG_KEY, catalog);
      return clone(course);
    },
    /** Ajoute une leçon structurée et, si demandé, une ressource pédagogique externe HTTPS. */
    addLesson(courseId, lesson) {
      const resourceUrl = text(lesson?.resourceUrl);
      const resourceTitle = text(lesson?.resourceTitle);
      if (!text(lesson?.title) || !text(lesson?.content)) throw new TypeError("ACADEMIE_LESSON_INVALID");
      if (resourceUrl && (!resourceTitle || !/^https:\/\//i.test(resourceUrl))) throw new TypeError("ACADEMIE_RESOURCE_INVALID");
      if (!resourceUrl && resourceTitle) throw new TypeError("ACADEMIE_RESOURCE_INVALID");
      const catalog = getCatalog();
      const course = catalog.find(item => item.id === courseId);
      if (!course) throw new Error("ACADEMIE_COURSE_NOT_FOUND");
      course.lessons = Array.isArray(course.lessons) ? course.lessons : [];
      course.lessons.push({
        id: "lesson-" + Date.now().toString(36) + "-" + (course.lessons?.length || 0),
        chapter: text(lesson.chapter) || "Généralités",
        subchapter: text(lesson.subchapter),
        title: text(lesson.title),
        content: text(lesson.content),
        resources: resourceUrl ? [{ title: resourceTitle, url: resourceUrl, type: ["pdf", "video", "link"].includes(lesson.resourceType) ? lesson.resourceType : "link" }] : []
      });
      writeJSON(CATALOG_KEY, catalog);
      return clone(course);
    },
    /** Ajoute une question de quiz avec trois choix et une réponse correcte validée. */
    addQuizQuestion(courseId, question) {
      const choices = Array.isArray(question?.choices) ? question.choices.map(text) : [];
      const answer = Number(question?.answer);
      if (!text(question?.question) || choices.length < 2 || choices.some(choice => !choice) ||
          !Number.isInteger(answer) || answer < 0 || answer >= choices.length) {
        throw new TypeError("ACADEMIE_QUIZ_QUESTION_INVALID");
      }
      const catalog = getCatalog();
      const course = catalog.find(item => item.id === courseId);
      if (!course) throw new Error("ACADEMIE_COURSE_NOT_FOUND");
      course.quiz = Array.isArray(course.quiz) ? course.quiz : [];
      course.quiz.push({ question: text(question.question), choices, answer });
      writeJSON(CATALOG_KEY, catalog);
      return clone(course);
    },
    /** Contrôle explicitement le cycle brouillon/publié dans l'administration locale. */
    setCourseStatus(courseId, status) {
      if (!["draft", "published"].includes(status)) throw new TypeError("ACADEMIE_COURSE_STATUS_INVALID");
      const catalog = getCatalog();
      const course = catalog.find(item => item.id === courseId);
      if (!course) throw new Error("ACADEMIE_COURSE_NOT_FOUND");
      if (status === "published" && (!course.lessons?.length || !course.quiz?.length)) {
        throw new Error("ACADEMIE_COURSE_CONTENT_INCOMPLETE");
      }
      course.status = status;
      writeJSON(CATALOG_KEY, catalog);
      return clone(course);
    },
    markLessonComplete(courseId, lessonId) {
      const course = getCatalog().find(item => item.id === courseId);
      if (!course || !course.lessons?.some(lesson => lesson.id === lessonId)) throw new Error("ACADEMIE_LESSON_NOT_FOUND");
      const progress = getProgress();
      progress[courseId] = progress[courseId] || { completedLessons: [], quizResults: [] };
      if (!progress[courseId].completedLessons.includes(lessonId)) progress[courseId].completedLessons.push(lessonId);
      writeJSON(progressKey, progress);
      return clone(progress[courseId]);
    },
    submitQuiz(courseId, answers) {
      const course = getCatalog().find(item => item.id === courseId);
      if (!course || !Array.isArray(course.quiz) || !course.quiz.length) throw new Error("ACADEMIE_QUIZ_UNAVAILABLE");
      if (!Array.isArray(answers) || answers.length !== course.quiz.length ||
          answers.some((answer, index) => !Number.isInteger(Number(answer)) || Number(answer) < 0 || Number(answer) >= course.quiz[index].choices.length)) {
        throw new TypeError("ACADEMIE_QUIZ_ANSWERS_INVALID");
      }
      const score = course.quiz.reduce((total, question, index) => total + (Number(answers[index]) === question.answer ? 1 : 0), 0);
      const percentage = Math.round(score / course.quiz.length * 100);
      const passingScore = Number.isInteger(Number(course.passingScore)) ? Number(course.passingScore) : 70;
      const result = { score, total: course.quiz.length, percentage, passingScore, passed: percentage >= passingScore, completedAt: new Date().toISOString() };
      const progress = getProgress();
      progress[courseId] = progress[courseId] || { completedLessons: [], quizResults: [] };
      progress[courseId].quizResults.push(result);
      writeJSON(progressKey, progress);
      return clone(result);
    },
    /** Bilan pédagogique local ; ces indicateurs ne constituent pas une certification. */
    getLearningSummary() {
      const catalog = getCatalog().filter(course => course.status === "published");
      const progress = getProgress();
      const lessonsTotal = catalog.reduce((sum, course) => sum + (course.lessons?.length || 0), 0);
      const lessonsCompleted = catalog.reduce((sum, course) => sum + Math.min(course.lessons?.length || 0, progress[course.id]?.completedLessons?.length || 0), 0);
      const assessments = catalog.map(course => {
        const attempts = progress[course.id]?.quizResults || [];
        const latest = attempts.at(-1) || null;
        return { courseId: course.id, courseTitle: course.title, domain: course.domain, latestAttempt: latest ? clone(latest) : null, passed: Boolean(latest?.passed) };
      });
      return { lessonsCompleted, lessonsTotal, lessonPercentage: lessonsTotal ? Math.round(lessonsCompleted / lessonsTotal * 100) : 0, assessmentsPassed: assessments.filter(item => item.passed).length, assessmentsTotal: assessments.length, assessments };
    },
    /** Suit l'acquisition des compétences à partir des leçons et de l'évaluation finale. */
    getCompetencySummary() {
      const catalog = getCatalog().filter(course => course.status === "published");
      const progress = getProgress();
      return catalog.flatMap(course => {
        const outcomes = Array.isArray(course.outcomes) ? course.outcomes : [];
        const completed = progress[course.id]?.completedLessons?.length || 0;
        const total = course.lessons?.length || 0;
        const attempts = progress[course.id]?.quizResults || [];
        const passed = Boolean(attempts.at(-1)?.passed);
        const status = passed && total > 0 && completed >= total ? "acquise" : completed > 0 || attempts.length ? "en cours" : "à démarrer";
        return outcomes.map(competency => ({ courseId: course.id, courseTitle: course.title, competency, status }));
      });
    },
    getProgress() { return clone(getProgress()); },
    /** Affecte un parcours à un identifiant CORE existant ; ne crée jamais de compte. */
    assignCourse(courseId, targetUserId, assignedBy) {
      const learner = safeId(targetUserId);
      const actor = safeId(assignedBy);
      const course = getCatalog().find(item => item.id === courseId && item.status === "published");
      if (!learner || !actor || !course) throw new TypeError("ACADEMIE_ASSIGNMENT_INVALID");
      const assignments = readJSON(ASSIGNMENTS_KEY, []);
      const list = Array.isArray(assignments) ? assignments : [];
      const existing = list.find(item => item.courseId === courseId && item.learnerId === learner && item.status === "active");
      if (existing) return clone(existing);
      const assignment = { id: "assignment-" + Date.now().toString(36) + "-" + list.length, courseId, courseTitle: course.title, learnerId: learner, assignedBy: actor, assignedAt: new Date().toISOString(), status: "active" };
      list.push(assignment);
      writeJSON(ASSIGNMENTS_KEY, list);
      return clone(assignment);
    },
    /** Retourne les affectations locales ; la liste d'identités reste fournie par CORE. */
    getAssignments() {
      const assignments = readJSON(ASSIGNMENTS_KEY, []);
      return Array.isArray(assignments) ? clone(assignments) : [];
    },
    getAssignedCourseIds(targetUserId = learnerId) {
      return this.getAssignments().filter(item => item.learnerId === safeId(targetUserId) && item.status === "active").map(item => item.courseId);
    },
    saveCaseReflection(reflection) {
      const value = { immediateActions: text(reflection?.immediateActions), impact: text(reflection?.impact), causes: text(reflection?.causes), capa: text(reflection?.capa), updatedAt: new Date().toISOString() };
      writeJSON(CASE_KEY + ":" + learnerId, value);
      return clone(value);
    },
    getCaseReflection() { return readJSON(CASE_KEY + ":" + learnerId, {}); },
    /** Enregistre les réponses d'un cas par apprenant et par parcours dans le stockage local. */
    saveCourseCaseResponse(courseId, answers) {
      const id = safeId(courseId);
      if (!id || !answers || typeof answers !== "object" || Array.isArray(answers)) throw new TypeError("ACADEMIE_CASE_RESPONSE_INVALID");
      const clean = Object.fromEntries(Object.entries(answers).map(([key, value]) => [safeId(key), text(value).slice(0, 5000)]));
      const record = { courseId: id, learnerId, answers: clean, updatedAt: new Date().toISOString() };
      writeJSON(COURSE_CASE_PREFIX + learnerId + ":" + id, record);
      return clone(record);
    },
    getCourseCaseResponse(courseId) {
      return readJSON(COURSE_CASE_PREFIX + learnerId + ":" + safeId(courseId), {});
    }
  });
}

const escapeHTML = value => String(value ?? "").replace(/[&<>"']/g, char => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const isAcademyAdmin = user => user?.id === "local-admin" || user?.role === "global_admin" ||
  (Array.isArray(user?.roles) && user.roles.some(role => ["global_admin", "qa_academy_admin", "academy_admin", "pedagogical_manager"].includes(role))) ||
  ["qa_academy_admin", "academy_admin", "pedagogical_manager"].includes(user?.role);


/** Regroupe les leçons par chapitre et affiche les ressources HTTPS référencées. */
function renderLessonGroups(course, record) {
  const groups = new Map();
  (course.lessons || []).forEach((lesson, index) => {
    const chapter = lesson.chapter || "Généralités";
    if (!groups.has(chapter)) groups.set(chapter, []);
    groups.get(chapter).push({ lesson, index });
  });
  if (!groups.size) return '<p class="qxa-empty">Ce parcours ne contient pas encore de leçon.</p>';
  return [...groups.entries()].map(([chapter, items], chapterIndex) => {
    const lessons = items.map(({ lesson, index }) => {
      const done = record.completedLessons?.includes(lesson.id);
      const resources = (lesson.resources || []).map(resource => {
        const kind = resource.type === "pdf" ? "PDF · " : resource.type === "video" ? "VIDÉO · " : "RESSOURCE · ";
        return '<a class="qxa-resource-link" href="' + escapeHTML(resource.url) + '" target="_blank" rel="noopener noreferrer">' + kind + escapeHTML(resource.title) + ' ↗</a>';
      }).join("");
      return '<article class="qxa-lesson"><span class="qxa-lesson-index">' + String(index + 1).padStart(2, "0") +
        '</span><div><small class="qxa-subchapter">' + escapeHTML(lesson.subchapter || "Leçon") +
        '</small><h3>' + escapeHTML(lesson.title) + '</h3><p>' + escapeHTML(lesson.content) +
        '</p>' + resources + '</div><div class="qxa-lesson-actions"><button type="button" class="qxa-notes-trigger" data-lesson-notes="' + escapeHTML(lesson.id) + '" aria-label="Afficher les notes de cette leçon" title="Notes de la leçon">▤</button><button type="button" data-complete="' + escapeHTML(lesson.id) +
        '" ' + (done ? "disabled" : "") + '>' + (done ? "Terminée ✓" : "Marquer comme terminée") + '</button></div></article>';
    }).join("");
    return '<section class="qxa-chapter"><header><span>CHAPITRE ' + String(chapterIndex + 1).padStart(2, "0") +
      '</span><h3>' + escapeHTML(chapter) + '</h3></header>' + lessons + '</section>';
  }).join("");
}


/** Formate les compétences suivies dans le tableau de bord apprenant. */
function learningCompetencies(store) {
  return store.getCompetencySummary();
}

/** Affiche les compétences, prérequis, cas pratique et références du parcours. */
function renderCourseExtras(course, store) {
  const outcomes = (course.outcomes || []).map(item => "<li>" + escapeHTML(item) + "</li>").join("");
  const tasks = (course.caseStudy?.tasks || []).map(item => "<li>" + escapeHTML(item) + "</li>").join("");
  const refs = (course.references || []).map(ref => '<li><a class="qxa-resource-link" href="' + escapeHTML(ref.url) + '" target="_blank" rel="noopener noreferrer">' + escapeHTML(ref.title) + " ↗</a></li>").join("");
  return (outcomes ? '<section class="qxa-course-extras"><h3>Compétences visées</h3><ul>' + outcomes + "</ul></section>" : "") +
    (course.prerequisites ? '<section class="qxa-course-extras"><h3>Prérequis</h3><p>' + escapeHTML(course.prerequisites) + "</p></section>" : "") +
    (course.caseStudy ? (() => {
      const saved = store.getCourseCaseResponse(course.id);
      const fields = (course.caseStudy.tasks || []).map((task, index) => '<label class="qxa-case-answer"><span>' + (index + 1) + '. ' + escapeHTML(task) + '</span><textarea name="answer' + index + '" rows="3" maxlength="5000">' + escapeHTML(saved.answers?.["answer" + index] || "") + '</textarea></label>').join("");
      return '<section class="qxa-course-extras qxa-case-study"><span class="qxa-eyebrow">ATELIER INTERACTIF · CAS PÉDAGOGIQUE</span><h3>' + escapeHTML(course.caseStudy.title) + '</h3><p>' + escapeHTML(course.caseStudy.scenario) + '</p><form class="qxa-admin-form" data-course-case-form data-course-id="' + escapeHTML(course.id) + '">' + fields + '<button type="submit" class="qxa-primary">Enregistrer mes réponses</button><p class="qxa-form-status" aria-live="polite">' + (saved.updatedAt ? 'Dernière sauvegarde locale : ' + escapeHTML(new Date(saved.updatedAt).toLocaleString("fr-FR")) : 'Réponds aux questions puis enregistre ton analyse.') + '</p></form>' + (course.caseStudy.correction ? '<details class="qxa-case-correction"><summary>Afficher les repères de correction</summary><p>' + escapeHTML(course.caseStudy.correction) + '</p></details>' : '') + '<small>Cas fictif de formation. Les réponses sont conservées localement sur cet appareil ; elles ne sont ni notées ni transmises à un formateur.</small></section>';
    })() : "") +
    (refs ? '<section class="qxa-course-extras"><h3>Références réglementaires et techniques</h3><ul>' + refs + '</ul><small>Vérifier la version en vigueur et l’applicabilité au contexte du site.</small></section>' : "");
}

/** Monte l'espace pédagogique et vérifie le contexte d'identité fourni par le portail. */
export function mountQaAcademy(container, { user, storage } = {}) {
  if (!container || typeof container.replaceChildren !== "function") throw new TypeError("ACADEMIE_CONTAINER_REQUIRED");
  if (!user?.id) throw new Error("ACADEMIE_AUTHENTICATED_USER_REQUIRED");
  const store = createAcademyStore({ storage, userId: user.id });
  const admin = isAcademyAdmin(user);
  let activeView = "dashboard";
  let selectedCourseId = null;
  let activePath = null; // parcours métier en cours de lecture

  const shell = document.createElement("div");
  shell.className = "qxa-shell";
  shell.innerHTML = `
    <aside class="qxa-sidebar">
      <div class="qxa-brand"><img class="qxa-mark" src="qualexa-logo-ruban-classique.png" alt="QUALEXA"><span><b>QUALEXA</b><small>ACADEMIE · QUALITY LEARNING</small></span></div>
      <div class="qxa-version">QUALEXA ACADEMIE <b>V${ACADEMIE_VERSION}</b></div>
      <nav class="qxa-nav" aria-label="Navigation Académie">
        <button type="button" data-view="dashboard">Vue d'ensemble</button>
        <button type="button" data-view="paths">Parcours métiers</button>
        <button type="button" data-view="courses">Formations</button>
        <button type="button" data-view="cases">Ateliers pratiques</button>
        ${admin ? '<button type="button" data-view="admin">Administration pédagogique</button>' : ""}
      </nav>
      <div class="qxa-sidebar-foot">Compte QUALEXA : ${escapeHTML(user.full_name || user.name || user.username || user.id)}</div>
    </aside>
    <main class="qxa-main">
      <header class="qxa-topbar"><div><span class="qxa-eyebrow">FORMATION EN ASSURANCE QUALITÉ ET MANAGEMENT QUALITÉ</span><h1 class="qxa-title">Espace d'apprentissage</h1></div><span class="qxa-user-chip">${admin ? "Équipe pédagogique" : "Apprenant"}</span><button type="button" class="qxa-secondary" data-portal-back>← Retour aux Q-APP</button></header>
      <section class="qxa-content" aria-live="polite"></section>
      <footer class="qxa-footer">QUALEXA ACADEMIE · V${ACADEMIE_VERSION} · Mode développement local</footer>
    </main>`;
  container.replaceChildren(shell);
  const content = shell.querySelector(".qxa-content");
  const title = shell.querySelector(".qxa-title");
  // Permet de quitter Q-ACADEMIE et de restaurer le portail sans recharger la page.
  shell.querySelector("[data-portal-back]").addEventListener("click", () => container.dispatchEvent(new CustomEvent("academoe:back", { bubbles: true })));

  function courseProgress(course) {
    const record = store.getProgress()[course.id] || {};
    const completed = Array.isArray(record.completedLessons) ? record.completedLessons.length : 0;
    const total = course.lessons?.length || 0;
    return { completed, total, percentage: total ? Math.round(completed / total * 100) : 0 };
  }
  function renderDashboard() {
    const courses = store.listCourses();
    const progress = store.getProgress();
    const completed = Object.values(progress).reduce((sum, item) => sum + (item.completedLessons?.length || 0), 0);
    const learning = store.getLearningSummary();
    const cards = courses.slice(0, 3).map(course => {
      const p = courseProgress(course);
      return `<article class="qxa-course-card"><span class="qxa-card-domain">${escapeHTML(course.domain)}</span><h3>${escapeHTML(course.title)}</h3><p>${escapeHTML(course.objective)}</p><div class="qxa-progress"><span style="width:${p.percentage}%"></span></div><small>${p.completed}/${p.total} leçons terminées</small><button type="button" data-course="${escapeHTML(course.id)}">Continuer le parcours →</button></article>`;
    }).join("");
    content.innerHTML = `
      <section class="qxa-hero"><span class="qxa-eyebrow">DÉVELOPPER LES COMPÉTENCES QUALITÉ</span><h2>Apprendre. Pratiquer. Maîtriser.</h2><p>Des enseignements spécialisés, des situations professionnelles et des méthodes applicables au quotidien des équipes qualité.</p></section>
      <div class="qxa-stats"><article><b>${courses.length}</b><span>Formations publiées</span></article><article><b>${completed}</b><span>Leçons terminées</span></article><article><b>${Object.keys(progress).length}</b><span>Formations commencées</span></article><article><b>${learning.assessmentsPassed}/${learning.assessmentsTotal}</b><span>Évaluations réussies</span></article></div>
      <div class="qxa-section-heading"><div><span class="qxa-eyebrow">SÉLECTION PÉDAGOGIQUE</span><h2>Reprendre son apprentissage</h2></div><button type="button" class="qxa-secondary" data-view="courses">Toutes les formations</button></div>
      <div class="qxa-course-grid">${cards || '<p class="qxa-empty">Aucun parcours publié pour le moment.</p>'}</div>
      <section class="qxa-competency-panel"><div class="qxa-section-heading"><div><span class="qxa-eyebrow">DÉVELOPPEMENT PROFESSIONNEL</span><h2>Suivi des compétences</h2><p>Une compétence est considérée comme acquise lorsque les leçons du parcours sont terminées et que l’évaluation finale est réussie.</p></div></div><div class="qxa-competency-list">${learningCompetencies(store).map(item => '<article><span>' + escapeHTML(item.competency) + '</span><small>' + escapeHTML(item.courseTitle) + '</small><b class="qxa-competency-status ' + item.status.replace(/\s/g, '-') + '">' + escapeHTML(item.status) + '</b></article>').join('') || '<p class="qxa-empty">Aucune compétence définie.</p>'}</div></section>
      <p class="qxa-local-warning">${store.storageMode === "persistent" ? "Mode développement : les contenus et la progression sont conservés dans le navigateur de cet appareil. Ils ne sont pas synchronisés entre utilisateurs ou postes." : "Mode mémoire temporaire : le navigateur bloque le stockage local. Les données saisies seront perdues à la fermeture ou au rechargement de cette page."}</p>`;
    mountCompetencies(content, store);
  }
  function renderCourses() {
    const allCourses = store.listCourses({ includeDrafts: admin });
    // Sans affectation explicite, le catalogue reste consultable en développement.
    const assignedIds = store.getAssignedCourseIds(user.id);
    const courses = !admin && assignedIds.length ? allCourses.filter(course => assignedIds.includes(course.id)) : allCourses;
    content.innerHTML = `<div class="qxa-section-heading"><div><span class="qxa-eyebrow">OFFRE PÉDAGOGIQUE</span><h2>Formations spécialisées</h2><p>Assurance qualité, opérations qualité, management et conformité réglementaire.</p></div>${admin ? '<button type="button" class="qxa-primary" data-view="admin">Créer un parcours</button>' : ""}</div><div class="qxa-course-grid">${courses.map(course => { const p = courseProgress(course); return `<article class="qxa-course-card"><span class="qxa-card-domain">${escapeHTML(course.domain)} · ${escapeHTML(course.level)}</span><h3>${escapeHTML(course.title)}</h3><p>${escapeHTML(course.description)}</p><div class="qxa-card-meta"><span>◷ ${escapeHTML(course.duration || "À définir")}</span><span>${(course.lessons?.length || 0)} leçons</span><span>${p.percentage}%</span></div><div class="qxa-progress"><span style="width:${p.percentage}%"></span></div><button type="button" data-course="${escapeHTML(course.id)}">Ouvrir le parcours →</button></article>`; }).join("") || '<p class="qxa-empty">Aucun parcours disponible.</p>'}</div>`;
    mountSearch(content);
  }
  function renderCourse(courseId) {
    const course = store.getCourse(courseId);
    if (!course || (course.status !== "published" && !admin)) return renderCourses();
    selectedCourseId = courseId;
    const p = courseProgress(course);
    const record = store.getProgress()[course.id] || {};
    content.innerHTML = `<button type="button" class="qxa-back-inline" data-view="courses">← Retour aux formations</button><section class="qxa-course-head"><span class="qxa-card-domain">${escapeHTML(course.domain)} · ${escapeHTML(course.level)}</span><h2>${escapeHTML(course.title)}</h2><p>${escapeHTML(course.objective)}</p><div class="qxa-progress"><span style="width:${p.percentage}%"></span></div><small>Progression : ${p.completed}/${p.total} leçons</small><p class="qxa-assessment-rule">Seuil de réussite : <b>${Number(course.passingScore) || 70}%</b></p></section><div class="qxa-lesson-list">${renderLessonGroups(course, record)}</div>${renderCourseExtras(course, store)}${course.quiz?.length ? `<section class="qxa-quiz"><span class="qxa-eyebrow">VÉRIFICATION DES ACQUIS</span><h3>Évaluation finale du parcours</h3><form data-quiz-form>${course.quiz.map((question, index) => `<fieldset><legend>${index + 1}. ${escapeHTML(question.question)}</legend>${shuffledIndexes(question.choices.length).map(choiceIndex => `<label><input type="radio" name="q${index}" value="${choiceIndex}" required> ${escapeHTML(question.choices[choiceIndex])}</label>`).join("")}</fieldset>`).join("")}<button type="submit" class="qxa-primary">Soumettre mon évaluation</button><p class="qxa-quiz-result" aria-live="polite"></p></form></section>` : ""}${admin ? '<button type="button" class="qxa-secondary" data-add-lesson>Ajouter une leçon</button>' : ""}`;
    mountExercises(content, course.id, store);
    enhanceQuiz(content);
    enhanceLessons(content);
    course.lessons.forEach(lesson => mountLessonNotes(content, { courseId: course.id, lessonId: lesson.id, user }));
    const assigned = store.getAssignedCourseIds(user.id);
    mountPathBar(content, store, activePath, course.id, !admin && assigned.length ? assigned : null);
  }
  function renderCases() {
    const saved = store.getCaseReflection();
    content.innerHTML = `<section class="qxa-section-heading"><div><span class="qxa-eyebrow">APPRENTISSAGE PAR LA PRATIQUE</span><h2>Atelier : investigation d'une déviation</h2><p>Un cas pédagogique fictif pour structurer le raisonnement qualité. Il ne constitue pas une procédure opérationnelle.</p></div></section><article class="qxa-case-scenario"><b>Situation</b><p>Lors de la revue du dossier de lot, l'équipe constate qu'une vérification en cours de conditionnement n'est pas documentée. Le lot est encore en quarantaine. Les informations disponibles ne permettent pas de déterminer immédiatement si le contrôle a été réalisé.</p><p><b>Consigne :</b> propose une démarche argumentée sans présumer de la cause ni conclure prématurément à la conformité du lot.</p></article><form class="qxa-case-form" data-case-form><label>1. Quelles actions immédiates proposes-tu ?<textarea name="immediateActions" required>${escapeHTML(saved.immediateActions || "")}</textarea></label><label>2. Quels impacts et périmètres dois-tu évaluer ?<textarea name="impact" required>${escapeHTML(saved.impact || "")}</textarea></label><label>3. Quelles pistes d'investigation permettraient d'identifier les causes ?<textarea name="causes" required>${escapeHTML(saved.causes || "")}</textarea></label><label>4. Quelles CAPA envisagerais-tu après confirmation des causes ?<textarea name="capa" required>${escapeHTML(saved.capa || "")}</textarea></label><button type="submit" class="qxa-primary">Enregistrer ma réflexion</button><p class="qxa-form-status" aria-live="polite"></p></form><p class="qxa-local-warning">La réflexion est enregistrée localement sur cet appareil. Elle n'est pas soumise à un formateur et ne fait pas l'objet d'une notation.</p>`;
  }
  function renderAdmin() {
    if (!admin) return renderDashboard();
    const courses = store.listCourses({ includeDrafts: true });
    content.innerHTML = `<div class="qxa-section-heading"><div><span class="qxa-eyebrow">ESPACE RÉSERVÉ</span><h2>Administration pédagogique</h2><p>Créer des parcours et structurer les leçons de formation.</p></div></div><form class="qxa-admin-form" data-course-form><label>Titre du parcours *<input name="title" required minlength="4"></label><label>Domaine *<select name="domain"><option>Assurance qualité</option><option>Management de la qualité</option><option>Opérations qualité</option><option>Audits et conformité</option><option>Validation et qualification</option><option>Réglementation pharmaceutique</option></select></label><label>Statut<select name="status"><option value="draft">Brouillon</option><option value="published">Publié (après ajout des leçons et du quiz)</option></select></label><label>Niveau<select name="level"><option>Fondamental</option><option>Intermédiaire</option><option>Avancé</option><option>Expert</option></select></label><label>Durée indicative<input name="duration" placeholder="Ex. 2 h 30"></label><label>Seuil de réussite (%)<input name="passingScore" type="number" min="50" max="100" step="1" value="70" required></label><label class="qxa-field-wide">Objectif pédagogique *<textarea name="objective" required minlength="10"></textarea></label><label class="qxa-field-wide">Présentation du parcours *<textarea name="description" required minlength="10"></textarea></label><button type="submit" class="qxa-primary">Créer le parcours</button><p class="qxa-form-status" aria-live="polite"></p></form><h3 class="qxa-admin-list-title">Parcours gérés localement</h3><div class="qxa-admin-list">${courses.map(course => `<article><div><b>${escapeHTML(course.title)}</b><small>${escapeHTML(course.domain)} · ${(course.lessons?.length || 0)} leçon(s) · ${escapeHTML(course.status)}</small></div><button type="button" data-course="${escapeHTML(course.id)}">Gérer les leçons</button><button type="button" data-edit-quiz="${escapeHTML(course.id)}">Gérer le quiz (${course.quiz?.length || 0})</button><button type="button" data-course-status="${escapeHTML(course.id)}" data-status="${course.status === "published" ? "draft" : "published"}">${course.status === "published" ? "Repasser en brouillon" : "Publier"}</button></article>`).join("")}</div><h3 class="qxa-admin-list-title">Affecter une formation à un compte CORE</h3><form class="qxa-admin-form" data-assignment-form><label>Identifiant du compte CORE *<input name="learnerId" required placeholder="Identifiant exact du compte existant"></label><label>Parcours publié *<select name="courseId" required>${courses.filter(course => course.status === "published").map(course => '<option value="' + escapeHTML(course.id) + '">' + escapeHTML(course.title) + '</option>').join("")}</select></label><button type="submit" class="qxa-primary">Affecter le parcours</button><p class="qxa-form-status" aria-live="polite"></p></form><h3 class="qxa-admin-list-title">Affectations enregistrées localement</h3><div class="qxa-admin-list">${store.getAssignments().map(item => '<article><div><b>' + escapeHTML(item.courseTitle) + '</b><small>Compte CORE : ' + escapeHTML(item.learnerId) + ' · Affecté le ' + escapeHTML(new Date(item.assignedAt).toLocaleDateString("fr-FR")) + '</small></div><span class="qxa-assignment-status">' + escapeHTML(item.status) + '</span></article>').join("") || '<p class="qxa-empty">Aucune affectation.</p>'}</div><p class="qxa-local-warning">${store.storageMode === "persistent" ? "Mode développement : les affectations sont stockées dans ce navigateur." : "Mode mémoire temporaire : les affectations seront perdues à la fermeture ou au rechargement."} L’identifiant saisi doit correspondre à un compte existant dans CORE. Cette interface ne crée, ne modifie et ne désactive aucun compte. Une affectation centralisée exige un service serveur CORE autorisé.</p>`;
  }
  function renderQuizEditor() {
    const course = store.getCourse(selectedCourseId);
    if (!admin || !course) return renderAdmin();
    content.innerHTML = `<button type="button" class="qxa-back-inline" data-view="admin">← Retour à l'administration</button><h2>Évaluation : ${escapeHTML(course.title)}</h2><div class="qxa-admin-list">${(course.quiz || []).map((item, index) => `<article><div><b>Question ${index + 1} : ${escapeHTML(item.question)}</b><small>${item.choices.length} choix · Réponse correcte : ${escapeHTML(item.choices[item.answer])}</small></div></article>`).join("") || '<p class="qxa-empty">Aucune question enregistrée.</p>'}</div><form class="qxa-admin-form" data-quiz-question-form><label class="qxa-field-wide">Question *<textarea name="question" required minlength="8"></textarea></label><label>Choix 1 *<input name="choice0" required></label><label>Choix 2 *<input name="choice1" required></label><label>Choix 3<input name="choice2"></label><label>Réponse correcte<select name="answer"><option value="0">Choix 1</option><option value="1">Choix 2</option><option value="2">Choix 3</option></select></label><button type="submit" class="qxa-primary">Ajouter la question</button><p class="qxa-form-status" aria-live="polite"></p></form><p class="qxa-local-warning">Les questions sont enregistrées dans le catalogue local de développement.</p>`;
  }
  function renderAddLesson() {
    const course = store.getCourse(selectedCourseId);
    if (!admin || !course) return renderCourses();
    content.innerHTML = `<button type="button" class="qxa-back-inline" data-course="${escapeHTML(course.id)}">← Retour au parcours</button><h2>Ajouter une leçon à « ${escapeHTML(course.title)} »</h2><form class="qxa-admin-form" data-lesson-form><label>Chapitre *<input name="chapter" required placeholder="Ex. Système qualité"></label><label>Sous-chapitre<input name="subchapter" placeholder="Ex. Gouvernance"></label><label>Titre de la leçon *<input name="title" required></label><label class="qxa-field-wide">Contenu pédagogique *<textarea name="content" rows="9" required></textarea></label><fieldset class="qxa-resource-field"><legend>Ressource externe facultative</legend><label>Type<select name="resourceType"><option value="link">Lien</option><option value="pdf">PDF</option><option value="video">Vidéo</option></select></label><label>Titre de la ressource<input name="resourceTitle"></label><label class="qxa-field-wide">URL HTTPS<input name="resourceUrl" type="url" placeholder="https://..." pattern="https://.*"></label><small>Les ressources sont référencées par lien. Le téléversement de fichiers n’est pas disponible dans cette version.</small></fieldset><button type="submit" class="qxa-primary">Enregistrer la leçon</button><p class="qxa-form-status" aria-live="polite"></p></form>`;
  }
  function navigate(view) {
    activeView = view;
    if (["dashboard", "courses", "paths", "cases", "admin"].includes(view)) activePath = null;
    title.textContent = ({ dashboard: "Espace d'apprentissage", courses: "Formations", paths: "Parcours métiers", cases: "Ateliers pratiques", admin: "Administration pédagogique", lesson: "Contenu pédagogique" })[view] || "QUALEXA ACADEMIE";
    shell.querySelectorAll("[data-view]").forEach(button => button.classList.toggle("active", button.dataset.view === view));
    if (view === "dashboard") renderDashboard();
    else if (view === "courses") renderCourses();
    else if (view === "paths") {
      const assigned = store.getAssignedCourseIds(user.id);
      mountPaths(content, store, !admin && assigned.length ? assigned : null);
    }
    else if (view === "cases") renderCases();
    else if (view === "admin") renderAdmin();
    else if (view === "lesson") renderAddLesson();
    else if (view === "quiz") renderQuizEditor();
  }
  shell.querySelector(".qxa-nav").addEventListener("click", event => {
    const button = event.target.closest("[data-view]");
    if (button) navigate(button.dataset.view);
  });
  content.addEventListener("click", event => {
    const courseButton = event.target.closest("[data-course]");
    if (courseButton) {
      activePath = courseButton.dataset.path || activePath;
      renderCourse(courseButton.dataset.course);
      if (courseButton.dataset.path) content.scrollIntoView?.({ block: "start" });
      return;
    }
    const viewButton = event.target.closest("[data-view]");
    if (viewButton) { navigate(viewButton.dataset.view); return; }
    const completeButton = event.target.closest("[data-complete]");
    if (completeButton && selectedCourseId) {
      store.markLessonComplete(selectedCourseId, completeButton.dataset.complete);
      renderCourse(selectedCourseId);
      return;
    }
    if (event.target.closest("[data-add-lesson]")) { navigate("lesson"); return; }
    const quizButton = event.target.closest("[data-edit-quiz]");
    if (quizButton) { selectedCourseId = quizButton.dataset.editQuiz; navigate("quiz"); return; }
    const statusButton = event.target.closest("[data-course-status]");
    if (statusButton && admin) {
      try { store.setCourseStatus(statusButton.dataset.courseStatus, statusButton.dataset.status); renderAdmin(); }
      catch (error) { window.alert(error.message === "ACADEMIE_COURSE_CONTENT_INCOMPLETE" ? "Ajoute au moins une leçon et une question de quiz avant publication." : "Changement de statut impossible."); }
    }
  });
  content.addEventListener("submit", event => {
    event.preventDefault();
    const form = event.target;
    const data = new FormData(form);
    if (form.matches("[data-assignment-form]")) {
      try {
        store.assignCourse(data.get("courseId"), data.get("learnerId"), user.id);
        renderAdmin();
        content.querySelector("[data-assignment-form] .qxa-form-status").textContent = "Parcours affecté au compte CORE dans le stockage local.";
      } catch {
        form.querySelector(".qxa-form-status").textContent = "Affectation impossible : vérifie l'identifiant CORE et le parcours publié.";
      }
    } else if (form.matches("[data-course-form]")) {
      try {
        const course = store.saveCourse({ title: data.get("title"), domain: data.get("domain"), level: data.get("level"), duration: data.get("duration"), passingScore: Number(data.get("passingScore")), objective: data.get("objective"), description: data.get("description"), status: data.get("status") });
        renderAdmin();
        content.querySelector(".qxa-form-status").textContent = "Parcours créé dans le stockage local de développement.";
        selectedCourseId = course.id;
      } catch (error) { form.querySelector(".qxa-form-status").textContent = "Création impossible : vérifie les champs obligatoires."; }
    } else if (form.matches("[data-lesson-form]")) {
      try { store.addLesson(selectedCourseId, { chapter: data.get("chapter"), subchapter: data.get("subchapter"), title: data.get("title"), content: data.get("content"), resourceType: data.get("resourceType"), resourceTitle: data.get("resourceTitle"), resourceUrl: data.get("resourceUrl") }); renderCourse(selectedCourseId); }
      catch { form.querySelector(".qxa-form-status").textContent = "Leçon non enregistrée : vérifie le contenu."; }
    } else if (form.matches("[data-quiz-question-form]")) {
      const choices = [data.get("choice0"), data.get("choice1"), data.get("choice2")].map(text).filter(Boolean);
      try {
        store.addQuizQuestion(selectedCourseId, { question: data.get("question"), choices, answer: Number(data.get("answer")) });
        renderQuizEditor();
        content.querySelector(".qxa-form-status").textContent = "Question ajoutée au quiz.";
      } catch { form.querySelector(".qxa-form-status").textContent = "Question invalide : vérifie l'énoncé, les choix et la réponse correcte."; }
    } else if (form.matches("[data-course-case-form]")) {
      const courseId = form.dataset.courseId;
      const course = store.getCourse(courseId);
      const answers = Object.fromEntries((course?.caseStudy?.tasks || []).map((_, index) => ["answer" + index, data.get("answer" + index)]));
      try {
        const saved = store.saveCourseCaseResponse(courseId, answers);
        form.querySelector(".qxa-form-status").textContent = "Réponses sauvegardées localement le " + new Date(saved.updatedAt).toLocaleString("fr-FR") + ". Compare ensuite ton raisonnement aux repères de correction.";
      } catch {
        form.querySelector(".qxa-form-status").textContent = "Sauvegarde impossible. Vérifie les réponses puis réessaie.";
      }
    } else if (form.matches("[data-case-form]")) {
      store.saveCaseReflection({ immediateActions: data.get("immediateActions"), impact: data.get("impact"), causes: data.get("causes"), capa: data.get("capa") });
      form.querySelector(".qxa-form-status").textContent = "Réflexion enregistrée localement.";
    } else if (form.matches("[data-quiz-form]")) {
      const course = store.getCourse(selectedCourseId);
      const answers = course.quiz.map((question, index) => Number(data.get("q" + index)));
      const result = store.submitQuiz(selectedCourseId, answers);
      const review = course.quiz.map((item, index) => {
        const correct = Number(answers[index]) === item.answer;
        return '<li><b>' + (correct ? "Correct" : "À revoir") + ' · ' + escapeHTML(item.question) + '</b><br><span>Réponse attendue : ' + escapeHTML(item.choices[item.answer]) + '</span>' + (QUIZ_EXPLANATIONS[item.question] ? '<br><em>' + escapeHTML(QUIZ_EXPLANATIONS[item.question]) + '</em>' : '') + '</li>';
      }).join("");
      form.querySelector(".qxa-quiz-result").innerHTML = '<p>Résultat : ' + result.score + '/' + result.total + ' (' + result.percentage + '%). ' + (result.passed ? "Seuil atteint : évaluation réussie." : "Seuil non atteint : poursuis les révisions.") + ' Tentative enregistrée localement.</p><details class="qxa-quiz-review"><summary>Consulter la correction détaillée</summary><ol>' + review + '</ol></details>';
    }
  });
  navigate("dashboard");
  return Object.freeze({ version: ACADEMIE_VERSION, navigate, store });
}