import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const workflow = await readFile(new URL("../../js/06-operations-workflow.js", import.meta.url), "utf8");
const register = await readFile(new URL("../../js/04-app-dashboard-equipment.js", import.meta.url), "utf8");
const exports = await readFile(new URL("../../js/07-exports-settings.js", import.meta.url), "utf8");
const core = await readFile(new URL("../../js/01-core.js", import.meta.url), "utf8");
const permissions = await readFile(new URL("../../js/09-users-permissions.js", import.meta.url), "utf8");





test("la restauration d'archive ne confirme pas un import dont la sauvegarde locale a échoué", () => {
  assert.match(exports, /if\(!saveDB\(\)\)\{db=previousDatabase;throw new Error\("La persistance de l’archive restaurée a échoué/);
});
test("une base locale illisible est sauvegardée avant réinitialisation et les écritures sont bloquées si la copie échoue", () => {
  assert.match(core, /recoveryBackupKey="elogbook_local_gmp_corrupt_backup_"/);
  assert.match(core, /localStorageRecoveryRequired=!recoveryBackupKey/);
  assert.match(core, /if\(localStorageRecoveryRequired\)\{toast\(/);
});
test("la récupération après une base locale illisible réinitialise toutes les collections métier", () => {
  assert.match(core, /catch\(error\)[\s\S]*?structures:\[\],registers:\[\],operation_events:\[\],reagents:\[\],spare_parts:\[\]/);
});
test("les anciennes opérations reçoivent une étape de workflow cohérente au chargement", () => {
  assert.match(core, /"En attente de vérification structure":"structure_verification"/);
  assert.match(core, /"En attente de vérification AQ":"qa_verification"/);
  assert.match(core, /"Opération vérifiée AQ":"completed"/);
  assert.match(core, /if\(e\.status==="Vérifié" && e\.verified_by_qa_at\)e\.status="Opération vérifiée AQ"/);
  assert.match(permissions, /entry\.workflow_stage!=="structure_verification"/);
});

test("l'historique conserve et affiche tous les retours pour correction", () => {
  assert.match(workflow, /rejectionHistory=e\.rejection_history\?\.length\?e\.rejection_history/);
  assert.match(workflow, /Historique des retours pour correction/);
});
test("les actions AQ et annulation affichées respectent le statut et l'étape du workflow", () => {
  assert.match(register, /e\.status==="En attente de vérification AQ"&&e\.workflow_stage==="qa_verification"/);
  assert.match(register, /if\(canCancelEntry\(e\)\)/);
  assert.match(workflow, /e\.status==="En attente de vérification AQ"&&e\.workflow_stage==="qa_verification"/);
});

test("la déclaration de fin est un enregistrement distinct et ne modifie pas la déclaration initiale", () => {
  assert.match(workflow, /declaration_kind:completed\?"operation_complete":"operation_in_progress"/);
  assert.match(workflow, /operation_code:nextOperationCode\(now,parent\.company_id\|\|currentUser\.company_id\|\|db\.companies\[0\]\.id\)/);
  assert.doesNotMatch(workflow, /operation_code:parent\.operation_code\+"-F01"/);
  assert.match(workflow, /parent_entry_id:parent\.id,declaration_kind:OPERATION_DECLARATION_KIND\.END/);
  assert.match(workflow, /Déclaration distincte ; déclaration initiale conservée sans modification/);
});

test("la ligne initiale conserve En cours après la création de la déclaration de fin", () => {
  const row = register.match(/const initialInProgress[\s\S]*?return \{id:e\.id,[\s\S]*?duration:[^,]+/);
  assert.ok(row, "mapping des colonnes de fin introuvable");
  assert.match(row[0], /end_date:initialInProgress\?"En cours"/);
  assert.match(row[0], /end_time:initialInProgress\?"En cours"/);
  assert.doesNotMatch(row[0], /finishDeclaration\?\.operation_end_at/);
});

test("l'export CSV conserve En cours sur la déclaration initiale", () => {
  assert.match(exports, /e\.operation_completed===false\?"En cours":datePart\(end\)/);
  assert.match(exports, /e\.operation_completed===false\?"En cours":timePart\(end\)/);
});
