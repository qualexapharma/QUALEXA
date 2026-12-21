import test from "node:test";
import assert from "node:assert/strict";
import { createAcademyStore, validateAcademyCourse, QA_ACADEMY_VERSION } from "./qa-academy-app.js";

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value))
  };
}

test("QA ACADÉMIE expose une version de module explicite", () => {
  assert.equal(QA_ACADEMY_VERSION, "1.0.0");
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
  const course = store.getCourse("qa-smq-001");
  const progress = store.markLessonComplete(course.id, course.lessons[0].id);
  assert.deepEqual(progress.completedLessons, [course.lessons[0].id]);
  const other = createAcademyStore({ storage, userId: "learner-2" });
  assert.deepEqual(other.getProgress(), {});
});

test("le store évalue un quiz et conserve le résultat local", () => {
  const store = createAcademyStore({ storage: memoryStorage(), userId: "learner-1" });
  const result = store.submitQuiz("qa-smq-001", [1, 1]);
  assert.equal(result.score, 2);
  assert.equal(result.percentage, 100);
  assert.equal(store.getProgress()["qa-smq-001"].quizResults.length, 1);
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
  assert.throws(() => store.saveCourse({ title: "x" }), { message: "QA_ACADEMY_COURSE_INVALID" });
  assert.throws(() => store.addLesson("qa-smq-001", { title: "", content: "" }), { message: "QA_ACADEMY_LESSON_INVALID" });
});

test("le store conserve la réflexion de cas pratique sans mélanger les apprenants", () => {
  const storage = memoryStorage();
  const first = createAcademyStore({ storage, userId: "learner-1" });
  first.saveCaseReflection({ immediateActions: "Mettre le lot en attente", impact: "Évaluer les lots", causes: "Examiner les enregistrements", capa: "Définir les actions" });
  assert.equal(first.getCaseReflection().immediateActions, "Mettre le lot en attente");
  const second = createAcademyStore({ storage, userId: "learner-2" });
  assert.deepEqual(second.getCaseReflection(), {});
});

test("le store refuse l'absence d'identité et de stockage", () => {
  assert.throws(() => createAcademyStore({ storage: memoryStorage(), userId: "" }), { message: "QA_ACADEMY_USER_REQUIRED" });
  assert.throws(() => createAcademyStore({ storage: null, userId: "learner-1" }), { message: "QA_ACADEMY_LOCAL_STORAGE_REQUIRED" });
});
