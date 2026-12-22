import test from "node:test";
import assert from "node:assert/strict";
import { calculateNextReviewDate,getReviewState,validateReviewRecord } from "../../src/solutions/riski/riski-review.js";
test("next review date uses UTC calendar days",()=>{assert.equal(calculateNextReviewDate("2026-01-01T00:00:00.000Z",30),"2026-01-31T00:00:00.000Z");});
test("review state distinguishes overdue and not applicable",()=>{assert.equal(getReviewState({status:"approved",next_review_at:"2020-01-01"},"2026-01-01").state,"overdue");assert.equal(getReviewState({status:"approved",next_review_at:"2026-12-22T00:00:00.000Z"},"2026-12-22T15:00:00.000Z").state,"due_today");assert.equal(getReviewState({status:"closed"}).state,"not_applicable");});
test("review record requires a conclusion",()=>{assert.equal(validateReviewRecord({reviewedAt:new Date().toISOString(),intervalDays:30,conclusion:"OK"}).valid,true);assert.equal(validateReviewRecord({reviewedAt:new Date().toISOString(),intervalDays:30,conclusion:""}).valid,false);});
