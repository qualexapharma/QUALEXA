import test from "node:test";import assert from "node:assert/strict";
import {createContinuityPlan,approveContinuityPlan,recordRecoveryTest,continuityReadiness} from "../../src/solutions/devi/continuity-plan.js";
const make=()=>createContinuityPlan({owner:"IT",rpo:"24 h",rto:"8 h",scope:"Base DEVI et pièces jointes",frequency:"Quotidienne",retention:"30 jours",storageLocation:"Zone sauvegarde sécurisée"});
test("crée un plan de continuité en brouillon",()=>assert.equal(make().status,"Brouillon"));
test("exige une approbation indépendante",()=>assert.throws(()=>approveContinuityPlan(make(),{approver:"IT",comment:"OK"})));
test("interdit un exercice avant approbation",()=>assert.throws(()=>recordRecoveryTest(make(),{status:"Réussi"})));
test("considère prêt uniquement après exercice réussi",()=>{let p=approveContinuityPlan(make(),{approver:"QA",comment:"Revu"});p=recordRecoveryTest(p,{status:"Réussi",performedBy:"IT2",actualRpo:"12 h",actualRto:"4 h",evidence:"REST-01",comment:"Restauration vérifiée"});assert.equal(continuityReadiness(p).ready,true)});
