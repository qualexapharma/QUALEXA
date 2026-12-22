import test from "node:test";
import assert from "node:assert/strict";
import { validateRiskCriteria,classifyRiskNpr } from "../../src/solutions/riski/riski-criteria.js";
const criteria={bands:[{min:1,max:25,label:"A"},{min:26,max:75,label:"B"},{min:76,max:125,label:"C"}]};
test("criteria require complete non-overlapping bands",()=>{assert.equal(validateRiskCriteria(criteria).valid,true);assert.equal(validateRiskCriteria({bands:[{min:1,max:50,label:"A"},{min:40,max:125,label:"B"}]}).valid,false);assert.equal(validateRiskCriteria({bands:[{min:1,max:20,label:"A"},{min:22,max:125,label:"B"}]}).valid,false);});
test("NPR classification uses only supplied organization criteria",()=>{assert.equal(classifyRiskNpr(30,criteria).label,"B");assert.equal(classifyRiskNpr(30,null).configured,false);});
