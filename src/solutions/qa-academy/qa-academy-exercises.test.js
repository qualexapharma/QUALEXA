import test from "node:test";
import assert from "node:assert/strict";
import { EXERCISES, evaluateExercise, shuffledIndexes } from "./qa-academy-exercises.js";
import { ACADEMIE_CURRICULUM } from "./academoe-curriculum.js";

test("aucune leçon du catalogue n'affiche undefined", () => {
  for (const lesson of ACADEMIE_CURRICULUM.flatMap(c => c.lessons)) {
    assert.notEqual(lesson.content, "undefined");
    assert.ok(lesson.title.length < 150, lesson.id);
  }
});
test("notation des exercices", () => {
  const list = EXERCISES["academoe-aq-03"];
  const [choice, , multi, order, number, text] = list;
  assert.equal(evaluateExercise(multi, [0, 1, 3]).correct, true);
  assert.equal(evaluateExercise(multi, [0, 2]).correct, false);
  assert.equal(evaluateExercise(order, [0, 1, 2, 3, 4]).correct, true);
  assert.equal(evaluateExercise(order, [1, 0, 2, 3, 4]).correct, false);
  assert.equal(evaluateExercise(list[6], [0, 1, 2, 0]).correct, true);
  assert.equal(evaluateExercise(list[6], [1, 1, 2, 0]).correct, false);
  assert.equal(evaluateExercise(list[6], [-1, 1, 2, 0]), null);
  assert.equal(evaluateExercise(choice, "1").correct, true);
  assert.equal(evaluateExercise(choice, "0").correct, false);
  assert.equal(evaluateExercise(choice, ""), null);
  assert.equal(evaluateExercise(number, "75 %").correct, true);
  assert.equal(evaluateExercise(number, "abc"), null);
  assert.equal(evaluateExercise(text, "mon énoncé").correct, null);
});
test("le mélange conserve tous les choix", () => {
  assert.deepEqual(shuffledIndexes(4).sort(), [0, 1, 2, 3]);
});