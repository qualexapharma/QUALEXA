import test from "node:test";
import assert from "node:assert/strict";
import {
  OPERATION_STATUSES as S, WORKFLOW_STAGES as W,
  canSignRealization, canVerifyStructure, canVerifyQA,
  canRejectOperation, canCorrectOperation, canCancelOperation,
  canLogicallyDeleteOperation, getOperationActionEligibility
} from "../../src/solutions/elogbook/services/operation-workflow-policy.js";

const entry = {
  id: "op1", status: S.DRAFT, workflow_stage: W.REALIZATION,
  created_by_id: "u1", declared_by_id: "u1", company_id: "c1",
  department: "Production", realization_signed_by_id: null,
  realization_signed_at: null, verification_exempt: false
};
const collaborator = { id: "u1", role: "collaborator" };
const verifier = { id: "v1", role: "structure_verifier" };
const qa = { id: "qa1", role: "quality_assurance" };
const admin = { id: "admin", role: "global_admin" };
const permissions = {
  canSeeEntry: () => true, sameCompany: () => true,
  canVerifyStructure: () => true
};

test("seul le collaborateur auteur peut signer la réalisation avant signature", () => {
  assert.equal(canSignRealization(entry, collaborator, permissions), true);
  assert.equal(canSignRealization(entry, { ...collaborator, id: "u2" }, permissions), false);
  assert.equal(canSignRealization({ ...entry, realization_signed_at: "2026-01-01" }, collaborator, permissions), false);
});
test("la vérification structure dépend du rôle, du statut, de l'étape et de la permission métier", () => {
  const pending = { ...entry, status: S.STRUCTURE_PENDING, workflow_stage: W.STRUCTURE_VERIFICATION,
    realization_signed_at: "2026-01-01T10:00:00Z", realization_signed_by_id: "u1" };
  assert.equal(canVerifyStructure(pending, verifier, permissions), true);
  assert.equal(canVerifyStructure(pending, qa, permissions), false);
  assert.equal(canVerifyStructure(entry, verifier, permissions), false);
  assert.equal(canVerifyStructure({ ...pending, workflow_stage: W.REALIZATION }, verifier, permissions), false);
  assert.equal(canVerifyStructure({ ...pending, realization_signed_by_id: verifier.id }, verifier, permissions), false);
  assert.equal(canVerifyStructure(pending, verifier, { canVerifyStructure: () => false }), false);
});
test("la vérification AQ exige la vérification structure et un signataire distinct", () => {
  const pending = { ...entry, status: S.QA_PENDING, workflow_stage: W.QA_VERIFICATION,
    verified_at: "2026-01-01T10:00:00Z", verified_by_id: "v1", realization_signed_by_id: "u1" };
  assert.equal(canVerifyQA(pending, qa, permissions), true);
  assert.equal(canVerifyQA(pending, { ...qa, id: "v1" }, permissions), false);
  assert.equal(canVerifyQA({ ...pending, verified_at: null }, qa, permissions), false);
  assert.equal(canVerifyQA({ ...pending, workflow_stage: W.REALIZATION }, qa, permissions), false);
});
test("le refus dépend de l'étape courante", () => {
  assert.equal(canRejectOperation(entry, collaborator, permissions), true);
  assert.equal(canRejectOperation(entry, { ...collaborator, id: "u2" }, permissions), false);
  assert.equal(canRejectOperation({ ...entry, status: S.STRUCTURE_PENDING, workflow_stage: W.STRUCTURE_VERIFICATION,
    realization_signed_at: "2026-01-01T10:00:00Z", realization_signed_by_id: "u1" }, verifier, permissions), true);
  const qaPending = { ...entry, status: S.QA_PENDING, workflow_stage: W.QA_VERIFICATION,
    realization_signed_at: "2026-01-01T09:00:00Z", realization_signed_by_id: "u1",
    verified_at: "2026-01-01T10:00:00Z", verified_by_id: "v1" };
  assert.equal(canRejectOperation(qaPending, qa, permissions), true);
  assert.equal(canRejectOperation({ ...qaPending, verified_at: null }, qa, permissions), false);
  assert.equal(canRejectOperation({ ...qaPending, verified_by_id: null }, qa, permissions), false);
  assert.equal(canRejectOperation({ ...qaPending, realization_signed_by_id: null }, qa, permissions), false);
  assert.equal(canRejectOperation({ ...entry, workflow_stage: W.STRUCTURE_VERIFICATION }, verifier, permissions), false);
  assert.equal(canRejectOperation({ ...entry, workflow_stage: W.COMPLETED }, qa, permissions), false);
});
test("seul le déclarant initial peut corriger une opération retournée", () => {
  const returned = { ...entry, workflow_stage: W.CORRECTION, status: S.RETURNED, declared_by_id: "u1" };
  assert.equal(canCorrectOperation(returned, collaborator), true);
  assert.equal(canCorrectOperation({ ...returned, status: S.DRAFT }, collaborator), false);
  assert.equal(canCorrectOperation(returned, { ...collaborator, id: "u2" }), false);
});
test("annulation avant signature par le déclarant, après signature par l'AQ uniquement", () => {
  assert.equal(canCancelOperation(entry, collaborator, permissions), true);
  assert.equal(canCancelOperation(entry, { ...collaborator, id: "u2" }, permissions), false);
  const qaDraft = { ...entry, declared_by_id: "qa1" };
  assert.equal(canCancelOperation(qaDraft, qa, permissions), true);
  assert.equal(canCancelOperation(qaDraft, { ...qa, id: "qa2" }, permissions), false);
  assert.equal(canCancelOperation(entry, verifier, permissions), false);
  assert.equal(canCancelOperation(entry, qa, permissions), false);
  const signed = { ...entry, realization_signed_at: "2026-01-01T10:00:00Z" };
  assert.equal(canCancelOperation(signed, qa, permissions), true);
  assert.equal(canCancelOperation(signed, verifier, permissions), false);
  assert.equal(canCancelOperation(signed, collaborator, permissions), false);
  assert.equal(canCancelOperation(signed, qa, { ...permissions, sameCompany: () => false }), false);
});
test("suppression logique d'une opération interdite pour tous les rôles", () => {
  assert.equal(canLogicallyDeleteOperation(entry, admin), false);
  assert.equal(canLogicallyDeleteOperation(entry, qa), false);
  assert.equal(canLogicallyDeleteOperation({ ...entry, deleted: true }, admin), false);
});
test("la synthèse expose les décisions sans modifier l'opération", () => {
  const result = getOperationActionEligibility(entry, collaborator, permissions);
  assert.equal(result.signRealization, true);
  assert.equal(result.cancel, true);
  assert.equal(result.logicallyDelete, false);
  assert.equal(entry.status, S.DRAFT);
});

test("l'AQ habilitée peut signer la réalisation lorsqu'elle est le déclarant initial", () => {
  const entry = {
    declared_by_id: "qa-1", workflow_stage: W.REALIZATION,
    status: S.DRAFT, realization_signed_at: null
  };
  const user = { id: "qa-1", role: "quality_assurance" };
  const permissions = { canSeeEntry: () => true };
  assert.equal(canSignRealization(entry, user, permissions), true);
});
