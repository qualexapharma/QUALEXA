import test from "node:test";
import assert from "node:assert/strict";
import { createRiskiHttpHandler } from "../../src/server/riski/http-handler.js";
const response=(status,body)=>({status,json:()=>body});
test("R-Q-RISKI handler rejects unauthenticated requests",async()=>{const handler=createRiskiHttpHandler({repository:{},getContext:async()=>null,verifyCsrf:async()=>true});const result=await handler(new Request("https://qualexa.test/api/riski/analyses"));assert.equal(result.status,401);});
test("Q-RISKI handler enforces CORE module access",async()=>{const handler=createRiskiHttpHandler({repository:{},getContext:async()=>({user:{id:"u-1",roles:["collaborator"],moduleAccess:[]}}),verifyCsrf:async()=>true});const result=await handler(new Request("https://qualexa.test/api/riski/analyses"));assert.equal(result.status,403);});
test("Q-RISKI handler requires CSRF validation for writes",async()=>{const handler=createRiskiHttpHandler({repository:{},getContext:async()=>({user:{id:"u-1",roles:["collaborator"],moduleAccess:["riski"]}}),verifyCsrf:async()=>false});const result=await handler(new Request("https://qualexa.test/api/riski/analyses",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({})}));assert.equal(result.status,403);});
test("Q-RISKI handler lists analyses only after authentication and access checks",async()=>{const handler=createRiskiHttpHandler({repository:{list:async()=>[{id:"a1"}]},getContext:async()=>({user:{id:"u-1",roles:["collaborator"],moduleAccess:["riski"]}}),verifyCsrf:async()=>true});const result=await handler(new Request("https://qualexa.test/api/riski/analyses"));assert.equal(result.status,200);assert.deepEqual((await result.json()).data,[{id:"a1"}]);});

test("Q-RISKI workflow approval requires explicit CORE permission",async()=>{const handler=createRiskiHttpHandler({repository:{get:async()=>({id:"a1",status:"in_review",risks:[{id:"r1"}]}),transitionStatus:async()=>({status:"approved"})},getContext:async()=>({user:{id:"u-1",roles:["collaborator"],moduleAccess:["riski:access"]}}),verifyCsrf:async()=>true});const result=await handler(new Request("https://qualexa.test/api/riski/analyses/a1/status",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"approved",comment:"Validé"})}));assert.equal(result.status,403);});
test("Q-RISKI workflow permits approval with dedicated CORE permission",async()=>{const handler=createRiskiHttpHandler({repository:{get:async()=>({id:"a1",status:"in_review",risks:[{id:"r1"}]}),transitionStatus:async()=>({status:"approved"})},getContext:async()=>({user:{id:"u-1",roles:["quality_assurance"],moduleAccess:["riski:access","riski:approve"]}}),verifyCsrf:async()=>true});const result=await handler(new Request("https://qualexa.test/api/riski/analyses/a1/status",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status:"approved",comment:"Validé"})}));assert.equal(result.status,200);});

test("Q-RISKI history is paginated and returns normalized audit events", async () => {
  const handler = createRiskiHttpHandler({
    repository: { listHistory: async ({ analysisId, limit, beforeId }) => {
      assert.equal(analysisId, "a1");
      assert.equal(limit, 10);
      assert.equal(beforeId, 9);
      return [{ id: "8", event_type: "ANALYSIS_CREATED", entity_type: "analysis", entity_id: "a1", created_at: "2026-12-22T10:00:00Z", after_data: { title: "Test" } }];
    } },
    getContext: async () => ({ user: { id: "u-1", roles: ["collaborator"], moduleAccess: ["riski"] } }),
    verifyCsrf: async () => true
  });
  const result = await handler(new Request("https://qualexa.test/api/riski/analyses/a1/history?limit=10&before=9"));
  assert.equal(result.status, 200);
  const body = await result.json();
  assert.equal(body.data.items[0].label, "Création de l'analyse");
  assert.deepEqual(body.data.items[0].changes, [{ field: "title", before: "—", after: "Test" }]);
});

test("Q-RISKI persists a review only when every checklist item and conclusion are supplied", async () => {
  let saved = null;
  const analysis = { id: "a1", status: "draft", method: "amdec_simple", risks: [{ id: "r1", failure_mode: "Défaut", actions: [] }] };
  const handler = createRiskiHttpHandler({
    repository: {
      get: async () => analysis,
      createReview: async input => { saved = input; return { id: "review-1", ...input }; }
    },
    getContext: async () => ({ user: { id: "u-1", roles: ["collaborator"], moduleAccess: ["riski"] } }),
    verifyCsrf: async () => true
  });
  const confirmedItemIds = ["scope", "references", "risk:r1:causes-effects", "risk:r1:scores"];
  const result = await handler(new Request("https://qualexa.test/api/riski/analyses/a1/reviews", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ reviewedAt: new Date().toISOString().slice(0, 10), conclusion: "Aucun changement requis.", confirmedItemIds })
  }));
  assert.equal(result.status, 201);
  assert.equal(saved.analysisId, "a1");
  assert.equal(saved.checklistSnapshot.length, 4);
  assert.deepEqual(saved.confirmedItemIds, confirmedItemIds);
});

test("Q-RISKI refuses incomplete review submissions", async () => {
  const handler = createRiskiHttpHandler({
    repository: { get: async () => ({ id: "a1", method: "amdec_simple", risks: [] }) },
    getContext: async () => ({ user: { id: "u-1", roles: ["collaborator"], moduleAccess: ["riski"] } }),
    verifyCsrf: async () => true
  });
  const result = await handler(new Request("https://qualexa.test/api/riski/analyses/a1/reviews", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ reviewedAt: new Date().toISOString().slice(0, 10), conclusion: "", confirmedItemIds: [] })
  }));
  assert.equal(result.status, 400);
  assert.equal((await result.json()).error, "QRI_REVIEW_INVALID");
});

test("Q-RISKI lists persisted reviews for the requested analysis", async () => {
  const handler = createRiskiHttpHandler({
    repository: { listReviews: async ({ analysisId }) => [{ id: "review-1", analysis_id: analysisId, conclusion: "Maintenir les mesures." }] },
    getContext: async () => ({ user: { id: "u-1", roles: ["collaborator"], moduleAccess: ["riski"] } }),
    verifyCsrf: async () => true
  });
  const result = await handler(new Request("https://qualexa.test/api/riski/analyses/a1/reviews"));
  assert.equal(result.status, 200);
  assert.equal((await result.json()).data[0].conclusion, "Maintenir les mesures.");
});
