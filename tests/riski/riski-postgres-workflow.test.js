import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresRiskiRepository } from "../../src/server/riski/postgres-riski-repository.js";
function setup(status){
 const sql=[];
 const client={query:async(statement)=>{sql.push(statement);if(statement==="BEGIN"||statement==="COMMIT"||statement==="ROLLBACK")return {rows:[]};if(statement.startsWith("SELECT * FROM public.qri_analyses"))return {rows:[{id:"a1",company_id:"c1",status}]};if(statement.startsWith("SELECT COUNT(*)"))return {rows:[{total:1}]};if(statement.startsWith("UPDATE public.qri_analyses SET status="))return {rows:[{id:"a1",status:"in_review"}]};if(statement.startsWith("INSERT INTO public.qri_audit_events"))return {rows:[]};throw new Error("UNEXPECTED_SQL "+statement);},release(){}};
 const pool={query:async()=>({rows:[]}),connect:async()=>client};
 return {repository:createPostgresRiskiRepository({pool,getAuthenticatedActor:async()=>({userId:"u1",companyId:"c1",active:true})}),sql};
}
test("repository submission rechecks draft state under row lock",async()=>{const {repository,sql}=setup("draft");const result=await repository.transitionStatus({analysisId:"a1",nextStatus:"in_review"});assert.equal(result.status,"in_review");assert.ok(sql.some(q=>q.includes("status='draft'")));});
test("repository rejects invalid state transitions before updating",async()=>{const {repository,sql}=setup("approved");await assert.rejects(repository.transitionStatus({analysisId:"a1",nextStatus:"in_review"}),/QRI_WORKFLOW_TRANSITION_NOT_ALLOWED/);assert.equal(sql.some(q=>q.startsWith("UPDATE public.qri_analyses SET status=")),false);});
