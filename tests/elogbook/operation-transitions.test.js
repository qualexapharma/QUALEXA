import test from "node:test";
import assert from "node:assert/strict";
import { prepareOperationRejection, prepareOperationCorrection } from "../../src/solutions/elogbook/services/operation-transitions.js";

const base={id:"op-1",status:"Retourné pour correction",workflow_stage:"correction",declared_by_id:"u1",description:"Ancienne",product:"P1",batch:"L1",operation_start_at:"2026-12-19T08:00:00.000Z",operation_end_at:"2026-12-19T09:00:00.000Z",operation_completed:true,realization_signed_at:"2026-12-19T10:00:00.000Z",realization_signed_by:"U1",verified_at:"2026-12-19T11:00:00.000Z",verified_by:"V1",verified_by_qa_at:"2026-12-19T12:00:00.000Z",verified_by_qa:"Q1"};
const user={id:"u1",full_name:"Utilisateur",role:"collaborator"};
const permission={canSeeEntry:()=>true,canVerifyStructure:()=>true};
const fixedNow=()=> "2026-12-20T08:00:00.000Z";

test("le refus prépare une nouvelle version sans muter l'entrée source",()=>{
 const source={...base,status:"Brouillon",workflow_stage:"realization",realization_signed_at:null};
 const result=prepareOperationRejection(source,user,permission,{reason:"Données à compléter",now:fixedNow});
 assert.equal(result.ok,true);assert.equal(result.entry.status,"Retourné pour correction");
 assert.equal(result.entry.workflow_stage,"correction");assert.equal(source.status,"Brouillon");
});


test("les retours successifs restent tous traçables après correction et nouvelle soumission",()=>{
 const initial={...base,status:"Brouillon",workflow_stage:"realization",realization_signed_at:null};
 const first=prepareOperationRejection(initial,user,permission,{reason:"Première anomalie",now:fixedNow});
 const corrected=prepareOperationCorrection(first.entry,user,{description:"Version corrigée",performed_at:"2026-12-19T08:00:00Z"},{now:fixedNow});
 const second=prepareOperationRejection(corrected.entry,user,permission,{reason:"Deuxième anomalie",now:fixedNow});
 assert.equal(second.ok,true);
 assert.equal(second.entry.rejection_history.length,2);
 assert.equal(second.entry.rejection_history[0].reason,"Première anomalie");
 assert.equal(second.entry.rejection_history[1].reason,"Deuxième anomalie");
 assert.equal(second.entry.correction_history.length,1);
});
test("le retour pour correction exige un motif explicite",()=>{
 const source={...base,status:"Brouillon",workflow_stage:"realization",realization_signed_at:null};
 const result=prepareOperationRejection(source,user,permission,{now:fixedNow});
 assert.deepEqual(result,{ok:false,code:"REASON_REQUIRED"});
});
test("le refus interdit un utilisateur non habilité",()=>{
 const result=prepareOperationRejection(base,{...user,id:"u2"},permission,{now:fixedNow});
 assert.deepEqual(result,{ok:false,code:"NOT_AUTHORIZED"});
});
test("la correction conserve les anciennes valeurs et réinitialise les signatures",()=>{
 const result=prepareOperationCorrection(base,user,{description:"Nouvelle",product:"P2",batch:"L2",performed_at:"2026-12-19T08:30",reason:"Rectification"},{now:fixedNow});
 assert.equal(result.ok,true);assert.equal(result.entry.status,"Brouillon");
 assert.equal(result.entry.realization_signed_at,null);assert.equal(result.entry.verified_at,null);
 assert.equal(result.entry.performed_at,"2026-12-19T08:30:00.000Z");
 assert.equal(result.entry.actual_performed_at,"2026-12-19T08:30:00.000Z");
 assert.equal(result.entry.correction_history.length,1);assert.equal(result.entry.correction_history[0].previous.description,"Ancienne");
 assert.equal(base.realization_signed_at,"2026-12-19T10:00:00.000Z");
});
test("la correction refuse une date future et une durée incohérente",()=>{
 assert.equal(prepareOperationCorrection(base,user,{description:"x",performed_at:"2026-12-21T08:00"},{now:fixedNow}).code,"FUTURE_DATE");
 assert.equal(prepareOperationCorrection(base,user,{description:"x",performed_at:"2026-12-19T10:00"},{now:fixedNow}).code,"INVALID_INTERVAL");
});

test("la correction préserve la fin des anciennes opérations sans indicateur operation_completed",()=>{
 const legacy={...base};delete legacy.operation_completed;
 const result=prepareOperationCorrection(legacy,user,{description:"Version corrigée",performed_at:"2026-12-19T08:30:00Z"},{now:fixedNow});
 assert.equal(result.ok,true);
 assert.equal(result.entry.operation_completed,true);
 assert.equal(result.entry.operation_end_at,"2026-12-19T09:00:00.000Z");
 assert.equal(result.entry.operation_duration_minutes,30);
});
