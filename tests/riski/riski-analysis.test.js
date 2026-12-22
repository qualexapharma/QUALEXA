import test from "node:test";
import assert from "node:assert/strict";
import { validateAnalysisInput, normalizeAnalysisInput, nextAnalysisNumber } from "../../src/solutions/riski/riski-analysis.js";
test("analysis requires title, method, objective and scope",()=>{assert.equal(validateAnalysisInput({}).valid,false);});
test("analysis normalization trims fields and validates method",()=>{const value=normalizeAnalysisInput({title:"  AMDEC ligne  ",method:"amdec_simple",objective:" Evaluer ",scope:" Ligne 1 "});assert.equal(value.title,"AMDEC ligne");assert.equal(value.objective,"Evaluer");assert.deepEqual(value.team,[]);});
test("analysis numbering is deterministic",()=>{assert.equal(nextAnalysisNumber(2026,7),"QR-2026-0007");assert.throws(()=>nextAnalysisNumber(2026,0));});
