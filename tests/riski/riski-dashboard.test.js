import test from "node:test";
import assert from "node:assert/strict";
import { summarizeRiskPortfolio,filterRiskAnalyses } from "../../src/solutions/riski/riski-dashboard.js";
test("dashboard summarizes analyses and risks",()=>{const result=summarizeRiskPortfolio([{id:"a",title:"A",status:"draft",method:"amdec_simple",risks:[{initial_npr:30,actions:[{due_date:"2020-01-01",status:"planned"}]}]}]);assert.equal(result.totalAnalyses,1);assert.equal(result.activeAnalyses,1);assert.equal(result.totalRisks,1);assert.equal(result.highestInitialNpr,30);assert.equal(result.overdueActions,1);});
test("advanced filters are cumulative",()=>{const items=[{title:"Ligne",method:"amdec_simple",status:"draft",updated_at:"2026-12-01"},{title:"Ligne",method:"amdec_developpee",status:"draft",updated_at:"2026-12-01"}];assert.equal(filterRiskAnalyses(items,{query:"ligne",method:"amdec_simple",status:"draft"}).length,1);});

test("date filters include the full end date",()=>{const items=[{title:"A",updated_at:"2026-12-22T00:00:00.000Z"},{title:"B",updated_at:"2026-12-22T20:00:00.000Z"}];assert.equal(filterRiskAnalyses(items,{from:"2026-12-22",to:"2026-12-22"}).length,2);});

import { summarizeReviewGovernance } from "../../src/solutions/riski/riski-dashboard.js";

test("review governance counts due, overdue, unscheduled and non-applicable analyses", () => {
  const result = summarizeReviewGovernance([
    { status: "approved", next_review_at: "2026-12-21T12:00:00Z" },
    { status: "approved", next_review_at: "2026-12-22T12:00:00Z" },
    { status: "approved", next_review_at: "2026-12-23T12:00:00Z" },
    { status: "draft" },
    { status: "closed", next_review_at: "2020-01-01" },
    { status: "archived" }
  ], "2026-12-22T08:00:00Z");
  assert.deepEqual(result, { overdue: 1, dueToday: 1, scheduled: 1, notScheduled: 1, notApplicable: 2, openActions: 0, ineffectiveActions: 0 });
});

test("review governance counts open and ineffective control actions", () => {
  const result = summarizeReviewGovernance([{ status: "draft", risks: [{ actions: [{ status: "planned" }, { status: "ineffective" }, { status: "verified" }] }] }], "2026-12-22");
  assert.equal(result.openActions, 1);
  assert.equal(result.ineffectiveActions, 1);
});
