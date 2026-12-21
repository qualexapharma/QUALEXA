import test from "node:test";
import assert from "node:assert/strict";
import { createAcademyStore, validateAcademyCourse, ACADEMIE_VERSION } from "./qa-academy-app.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

test("QUALEXA ACADEMIE expose une version de module explicite", () => {
  assert.equal(ACADEMIE_VERSION, "1.24.0");
});

test("validation d'un parcours pédagogique exige les champs structurants", () => {
  assert.equal(validateAcademyCourse({ title: "CAPA", domain: "Qualité", objective: "Comprendre les CAPA", description: "Décrire les étapes" }), true);
  assert.equal(validateAcademyCourse({ title: "A", domain: "Q", objective: "x", description: "" }), false);
  assert.equal(validateAcademyCourse(null), false);
});

test("le store initialise des parcours de formation spécialisés", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const courses = store.listCourses();
  assert.ok(courses.length >= 4);
  assert.ok(courses.some(course => course.title.includes("Déviations")));
  assert.ok(courses.every(course => course.status === "published"));
});

test("le store conserve les leçons terminées par utilisateur", () => {
  const storage = memoryStorage();
  const store = createAcademyStore({ storage, userId: "learner-1" });
  const course = store.getCourse("academoe-aq-01");
  const progress = store.markLessonComplete(course.id, course.lessons[0].id);
  assert.deepEqual(progress.completedLessons, [course.lessons[0].id]);
  const other = createAcademyStore({ storage, userId: "learner-2" });
  assert.deepEqual(other.getProgress(), {});
});

test("le store évalue un quiz et conserve le résultat local", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const result = store.submitQuiz("academoe-aq-01", [1, 1, 0, 1]);
  assert.equal(result.score, 4);
  assert.equal(result.percentage, 100);
  assert.equal(store.getProgress()["academoe-aq-01"].quizResults.length, 1);
});

test("l'administration pédagogique peut créer un parcours et ajouter une leçon", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const course = store.saveCourse({ title: "Audit avancé", domain: "Audits et conformité", objective: "Savoir conduire un audit complexe", description: "Approfondir la collecte et l'analyse des preuves." });
  assert.equal(course.lessons.length, 0);
  const updated = store.addLesson(course.id, { title: "Échantillonnage", content: "Définir une stratégie justifiée." });
  assert.equal(updated.lessons.length, 1);
  assert.equal(updated.lessons[0].title, "Échantillonnage");
});

test("le store refuse les données de cours et leçons invalides", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  assert.throws(() => store.saveCourse({ title: "x" }), { message: "ACADEMIE_COURSE_INVALID" });
  assert.throws(() => store.addLesson("academoe-aq-01", { title: "", content: "" }), { message: "ACADEMIE_LESSON_INVALID" });
});

test("le store conserve la réflexion de cas pratique sans mélanger les apprenants", () => {
  const storage = memoryStorage();
  const first = createAcademyStore({ storage, userId: "learner-1" });
  first.saveCaseReflection({ immediateActions: "Mettre le lot en attente", impact: "Évaluer les lots", causes: "Examiner les enregistrements", capa: "Définir les actions" });
  assert.equal(first.getCaseReflection().immediateActions, "Mettre le lot en attente");
  const second = createAcademyStore({ storage, userId: "learner-2" });
  assert.deepEqual(second.getCaseReflection(), {});
});

test("le store refuse l'absence d'identité et démarre en mémoire si le stockage est indisponible", () => {
  assert.throws(() => createAcademyStore({ storage: memoryStorage(), userId: "" }), { message: "ACADEMIE_USER_REQUIRED" });
  const store = createAcademyStore({ storage: null, userId: "learner-1" });
  assert.equal(store.storageMode, "memory-only");
  assert.ok(store.listCourses().length >= 22);
});

test("le store bascule en mémoire si le navigateur refuse les opérations de stockage", () => {
  const blockedStorage = {
    getItem() { throw new Error("SecurityError"); },
    setItem() { throw new Error("QuotaExceededError"); }
  };
  const store = createAcademyStore({ storage: blockedStorage, userId: "learner-blocked" });
  // Déclenche une lecture réelle : l'échec de stockage est alors détecté.
  store.listCourses();
  assert.equal(store.storageMode, "memory-only");
  const course = store.getCourse("academoe-aq-22");
  store.markLessonComplete(course.id, course.lessons[0].id);
  assert.deepEqual(store.getProgress()[course.id].completedLessons, [course.lessons[0].id]);
});

test("le catalogue normalise les collections corrompues avant le rendu", () => {
  const storage = memoryStorage();
  storage.setItem("qualexa.academoe.catalog.local.v1", JSON.stringify([{
    id: "legacy-broken-course", title: "Ancien parcours", status: "published",
    lessons: "not-an-array", quiz: [{ question: "Q ?", choices: "broken", answer: 0 }],
    references: {}, outcomes: null, caseStudy: { title: "Cas", tasks: "broken" }
  }]));
  const store = createAcademyStore({ storage, userId: "learner-normalize" });
  const course = store.getCourse("legacy-broken-course");
  assert.deepEqual(course.lessons, []);
  assert.deepEqual(course.quiz[0].choices, []);
  assert.deepEqual(course.references, []);
  assert.deepEqual(course.outcomes, []);
  assert.deepEqual(course.caseStudy.tasks, []);
});

test("le catalogue ignore les entrées nulles sans perdre les parcours valides", () => {
  const storage = memoryStorage();
  storage.setItem("qualexa.academoe.catalog.local.v1", JSON.stringify([
    null,
    { id: "custom-local-course", title: "Cours personnalisé", status: "published", lessons: [], quiz: [] }
  ]));
  const store = createAcademyStore({ storage, userId: "learner-corrupt-catalog" });
  const courses = store.listCourses({ includeDrafts: true });
  assert.ok(courses.some(course => course.id === "custom-local-course"));
  assert.ok(courses.some(course => course.id === "academoe-aq-22"));
});

test("l'administration ajoute une question de quiz valide", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const course = store.addQuizQuestion("academoe-aq-01", {
    question: "Quel est le but de la revue qualité ?",
    choices: ["Évaluer la performance du système", "Remplacer les audits"],
    answer: 0
  });
  assert.equal(course.quiz.length, 5);
  assert.equal(course.quiz.at(-1).answer, 0);
});

test("la publication exige au moins une leçon et une question", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const course = store.saveCourse({
    title: "Formation qualité avancée", domain: "Management qualité",
    objective: "Développer une analyse structurée", description: "Parcours approfondi de management de la qualité.",
    status: "draft"
  });
  assert.equal(course.status, "draft");
  assert.throws(() => store.setCourseStatus(course.id, "published"), { message: "ACADEMIE_COURSE_CONTENT_INCOMPLETE" });
  store.addLesson(course.id, { title: "Pilotage", content: "Définir les indicateurs de pilotage." });
  store.addQuizQuestion(course.id, { question: "Quel est le bon indicateur ?", choices: ["Mesurable", "Flou"], answer: 0 });
  assert.equal(store.setCourseStatus(course.id, "published").status, "published");
});

test("le store refuse les questions de quiz invalides et les statuts inconnus", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  assert.throws(() => store.addQuizQuestion("academoe-aq-01", { question: "Test ?", choices: ["A", "B"], answer: 5 }), { message: "ACADEMIE_QUIZ_QUESTION_INVALID" });
  assert.throws(() => store.setCourseStatus("academoe-aq-01", "approved"), { message: "ACADEMIE_COURSE_STATUS_INVALID" });
});

test("une leçon est structurée par chapitre et sous-chapitre", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const course = store.addLesson("academoe-aq-01", {
    chapter: "Gouvernance qualité", subchapter: "Responsabilités",
    title: "Rôle de la direction", content: "La direction définit et soutient le système qualité."
  });
  const lesson = course.lessons.at(-1);
  assert.equal(lesson.chapter, "Gouvernance qualité");
  assert.equal(lesson.subchapter, "Responsabilités");
  assert.deepEqual(lesson.resources, []);
});

test("une leçon peut référencer une ressource PDF ou vidéo HTTPS", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const course = store.addLesson("academoe-aq-01", {
    chapter: "Références", title: "Lire le guide", content: "Consulter le document associé.",
    resourceType: "pdf", resourceTitle: "Guide qualité", resourceUrl: "https://example.org/guide.pdf"
  });
  assert.deepEqual(course.lessons.at(-1).resources, [{
    title: "Guide qualité", url: "https://example.org/guide.pdf", type: "pdf"
  }]);
});

test("le store refuse les ressources sans titre ou URL HTTPS", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  assert.throws(() => store.addLesson("academoe-aq-01", {
    title: "Leçon", content: "Contenu", resourceTitle: "Guide", resourceUrl: "http://example.org/guide.pdf"
  }), { message: "ACADEMIE_RESOURCE_INVALID" });
  assert.throws(() => store.addLesson("academoe-aq-01", {
    title: "Leçon", content: "Contenu", resourceTitle: "Guide"
  }), { message: "ACADEMIE_RESOURCE_INVALID" });
});

test("le seuil de réussite est configurable et enregistré dans le résultat", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const course = store.saveCourse({ title: "Validation avancée", domain: "Validation et qualification", objective: "Comprendre les principes de validation", description: "Parcours avancé de validation pharmaceutique.", passingScore: 80 });
  store.addQuizQuestion(course.id, { question: "Question de validation ?", choices: ["A", "B"], answer: 0 });
  const result = store.submitQuiz(course.id, [0]);
  assert.equal(result.passingScore, 80);
  assert.equal(result.passed, true);
  assert.equal(result.percentage, 100);
});

test("une tentative sous le seuil échoue et les réponses invalides sont refusées", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const course = store.saveCourse({ title: "Audit qualité approfondi", domain: "Audits et conformité", objective: "Maîtriser la conduite des audits", description: "Parcours sur les audits qualité pharmaceutiques.", passingScore: 80 });
  store.addQuizQuestion(course.id, { question: "Quelle preuve retenir ?", choices: ["Fait vérifiable", "Rumeur"], answer: 0 });
  const result = store.submitQuiz(course.id, [1]);
  assert.equal(result.passed, false);
  assert.equal(result.percentage, 0);
  assert.throws(() => store.submitQuiz(course.id, []), { message: "ACADEMIE_QUIZ_ANSWERS_INVALID" });
  assert.throws(() => store.submitQuiz(course.id, [9]), { message: "ACADEMIE_QUIZ_ANSWERS_INVALID" });
});

test("le bilan apprenant agrège les leçons et la dernière évaluation", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const course = store.getCourse("academoe-aq-01");
  store.markLessonComplete(course.id, course.lessons[0].id);
  store.submitQuiz(course.id, [1, 1, 0, 1]);
  const summary = store.getLearningSummary();
  assert.ok(summary.lessonsCompleted >= 1);
  assert.ok(summary.lessonsTotal >= summary.lessonsCompleted);
  assert.equal(summary.assessmentsPassed, 1);
  assert.equal(summary.assessments[0].latestAttempt.passed, true);
});


test("le catalogue V1.8.0 expose les vingt-deux parcours AQ complets", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-v14" });
  const courses = store.listCourses();
  const academyCourses = courses.filter(course => course.id.startsWith("academoe-aq-"));
  assert.equal(academyCourses.length, 22);
  assert.ok(academyCourses.every(course => course.lessons.length >= 5));
  assert.ok(academyCourses.every(course => course.quiz.length >= 4));
  assert.ok(academyCourses.every(course => course.references.length >= 3));
  assert.ok(academyCourses.every(course => course.caseStudy?.tasks?.length >= 3));
});

test("la migration du catalogue ajoute les vingt-et-un parcours sans écraser les cours existants", () => {
  const storage = memoryStorage();
  storage.setItem("qualexa.academoe.catalog.local.v1", JSON.stringify([
    { id: "custom-local-course", title: "Cours personnalisé", status: "published", lessons: [], quiz: [] },
    { id: "qa-smq-001", title: "Cours existant modifié", status: "published", lessons: [], quiz: [] }
  ]));
  const store = createAcademyStore({ storage, userId: "learner-migration" });
  const courses = store.listCourses({ includeDrafts: true });
  assert.ok(courses.some(course => course.id === "custom-local-course"));
  assert.equal(courses.find(course => course.id === "qa-smq-001").title, "Cours existant modifié");
  assert.equal(courses.filter(course => course.id.startsWith("academoe-aq-")).length, 22);
});

test("les métadonnées pédagogiques des parcours sont conservées", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-metadata" });
  const course = store.getCourse("academoe-aq-03");
  assert.ok(course.outcomes.length >= 4);
  assert.ok(course.prerequisites.length > 10);
  assert.ok(course.references.some(ref => ref.title.includes("ICH Q9")));
  assert.ok(course.caseStudy.tasks.length >= 3);
});


test("le suivi des compétences distingue acquis, en cours et à démarrer", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-skills" });
  let summary = store.getCompetencySummary();
  assert.ok(summary.length >= 28);
  assert.ok(summary.every(item => item.status === "à démarrer"));
  const course = store.getCourse("academoe-aq-01");
  course.lessons.forEach(item => store.markLessonComplete(course.id, item.id));
  store.submitQuiz(course.id, [1, 1, 0, 1]);
  summary = store.getCompetencySummary();
  assert.ok(summary.filter(item => item.courseId === course.id).every(item => item.status === "acquise"));
});

test("V1.8.0 affecte un parcours publié à un identifiant CORE existant sans créer de compte", () => {
  const storage = memoryStorage();
  const admin = createAcademyStore({ storage, userId: "admin-1" });
  const assignment = admin.assignCourse("academoe-aq-01", "core-user-42", "admin-1");
  assert.equal(assignment.learnerId, "core-user-42");
  assert.equal(assignment.status, "active");
  assert.deepEqual(admin.getAssignedCourseIds("core-user-42"), ["academoe-aq-01"]);
  const learner = createAcademyStore({ storage, userId: "core-user-42" });
  assert.deepEqual(learner.getAssignedCourseIds(), ["academoe-aq-01"]);
  assert.equal(admin.getAssignments().length, 1);
});
test("les affectations refusent les comptes vides et les parcours non publiés", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "admin-1" });
  const draft = store.saveCourse({ title: "Parcours en brouillon", domain: "Assurance qualité", objective: "Apprendre les principes de gestion qualité", description: "Parcours à construire avant publication." });
  assert.throws(() => store.assignCourse(draft.id, "core-user-1", "admin-1"), { message: "ACADEMIE_ASSIGNMENT_INVALID" });
  assert.throws(() => store.assignCourse("academoe-aq-01", "", "admin-1"), { message: "ACADEMIE_ASSIGNMENT_INVALID" });
});

test("les sept nouveaux parcours AQ (08 à 14) sont complets et possèdent des identifiants distincts", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-v16" });
  const added = ["08","09","10","11","12","13","14"].map(n => store.getCourse("academoe-aq-" + n));
  assert.ok(added.every(Boolean));
  assert.equal(new Set(added.map(course => course.id)).size, 7);
  assert.ok(added.every(course => course.lessons.length === 5 && course.quiz.length === 4));
  assert.ok(added.every(course => course.references.length >= 3 && course.caseStudy.tasks.length >= 4));
});
test("les sept parcours spécialisés V1.7.0 sont complets et référencés", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-v17" });
  const added = ["15","16","17","18","19","20","21"].map(n => store.getCourse("academoe-aq-" + n));
  assert.ok(added.every(Boolean));
  assert.ok(added.every(course => course.lessons.length === 5 && course.quiz.length === 4));
  assert.ok(added.every(course => course.references.length >= 4));
  assert.ok(added.every(course => course.caseStudy.tasks.length >= 4));
  assert.ok(added.every(course => course.references.every(ref => /^https:\/\//.test(ref.url))));
});

test("les réponses aux études de cas sont sauvegardées séparément par apprenant et parcours", () => {
  const storage = memoryStorage();
  const learnerA = createAcademyStore({ storage, userId: "learner-a" });
  learnerA.saveCourseCaseResponse("academoe-aq-15", { answer0: "Évaluer le danger", answer1: "Préserver les données" });
  assert.equal(learnerA.getCourseCaseResponse("academoe-aq-15").answers.answer0, "Évaluer le danger");
  assert.deepEqual(learnerA.getCourseCaseResponse("academoe-aq-16"), {});
  const learnerB = createAcademyStore({ storage, userId: "learner-b" });
  assert.deepEqual(learnerB.getCourseCaseResponse("academoe-aq-15"), {});
});

test("le parcours de validation du nettoyage est interactif et fondé sur des références officielles", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-cleaning-validation" });
  const course = store.getCourse("academoe-aq-22");
  assert.ok(course);
  assert.match(course.title, /Validation du nettoyage/);
  assert.equal(course.lessons.length, 8);
  assert.equal(course.quiz.length, 8);
  assert.equal(course.caseStudy.tasks.length, 5);
  assert.ok(course.references.some(ref => ref.title.includes("EMA")));
  assert.ok(course.references.some(ref => ref.title.includes("PIC/S")));
  assert.ok(course.references.some(ref => ref.title.includes("FDA")));
  course.lessons.forEach(lesson => store.markLessonComplete(course.id, lesson.id));
  const attempt = store.submitQuiz(course.id, course.quiz.map(question => question.answer));
  assert.equal(attempt.percentage, 100);
  assert.equal(attempt.passed, true);
  store.saveCourseCaseResponse(course.id, { answer0: "Cartographier la cuve et les accessoires" });
  assert.equal(store.getCourseCaseResponse(course.id).answers.answer0, "Cartographier la cuve et les accessoires");
});


test("V1.21.0 expose le point d'entrée des notes de leçon dans le module", async () => {
  const source = await import("node:fs/promises").then(fs => fs.readFile(new URL("./qa-academy-app.js", import.meta.url), "utf8"));
  assert.match(source, /mountLessonNotes/);
  assert.match(source, /data-lesson-notes/);
});


test("V1.22.0 décrit l'espace d'échanges et ses catégories pédagogiques", async () => {
  const source = await import("node:fs/promises").then(fs => fs.readFile(new URL("./qa-academy-notes.js", import.meta.url), "utf8"));
  for (const term of ["Échanges entre apprenants", "Partager une idée", "Poser une question", "Partager une expérience", "Proposer une ressource", "data-note-reply", "Signaler"]) assert.ok(source.includes(term), term);
});


test("V1.23.0 renforce la lisibilité des leçons et l'espacement du texte", async () => {
  const source = await import("node:fs/promises").then(fs => fs.readFile(new URL("./qa-academy.css", import.meta.url), "utf8"));
  assert.match(source, /\.qxa-lesson p\{font-size:16px;line-height:1\.9/);
  assert.match(source, /\.qxa-lesson-list\{max-width:1100px;gap:18px/);
  assert.match(source, /\.qxa-lesson\{[^}]*padding:22px 20px/);
});


test("V1.23.1 ne dépend pas de CSS.escape pour monter les échanges de leçon", async () => {
  const source = await import("node:fs/promises").then(fs => fs.readFile(new URL("./qa-academy-notes.js", import.meta.url), "utf8"));
  assert.match(source, /querySelectorAll\("\[data-lesson-notes\]"\)/);
  assert.doesNotMatch(source, /CSS\.escape/);
});


test("V1.24.0 place les commandes précédente/suivante après le dernier chapitre", async () => {
  const source = await import("node:fs/promises").then(fs => fs.readFile(new URL("./qa-academy-lessons.js", import.meta.url), "utf8"));
  assert.match(source, /lessons\.at\(-1\)\.closest\("\.qxa-chapter"\)\.after\(nav\)/);
  assert.doesNotMatch(source, /lessons\[0\]\.closest\("\.qxa-chapter"\)\.before\(nav\)/);
});
