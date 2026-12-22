import test from "node:test";
import assert from "node:assert/strict";
import { calculateNpr, createSimpleRisk, validateSimpleRisk } from "../../src/solutions/riski/amdec-simple.js";
test("NPR is calculated as severity x occurrence x detectability",()=>{assert.equal(calculateNpr({severity:5,occurrence:3,detectability:2}),30);});
test("AMDEC simple risk captures fields and line-separated causes/effects",()=>{const risk=createSimpleRisk({failureMode:"Panne",causes:"Usure\\nDéfaut",effects:"Arrêt\\nRetard",severity:4,occurrence:2,detectability:3});assert.equal(risk.initialNpr,24);assert.deepEqual(risk.causes,["Usure","Défaut"]);assert.deepEqual(risk.effects,["Arrêt","Retard"]);});
test("invalid score is rejected",()=>{assert.equal(validateSimpleRisk({failureMode:"X",severity:6,occurrence:1,detectability:1}).valid,false);assert.throws(()=>calculateNpr({severity:0,occurrence:2,detectability:3}));});
