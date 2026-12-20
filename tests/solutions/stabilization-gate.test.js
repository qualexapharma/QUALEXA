import test from "node:test";import assert from "node:assert/strict";
import {createStabilizationReview,updateReleaseGate,decideStabilization,RELEASE_GATES} from "../../src/solutions/devi/stabilization-gate.js";
const make=()=>createStabilizationReview({version:"1.34",reviewOwner:"Product owner",scope:"Revue finale DEVI"});
test("initialise tous les critères de sortie",()=>assert.equal(Object.keys(make().checks).length,RELEASE_GATES.length));
test("refuse le feu vert si les critères ne sont pas traités",()=>assert.throws(()=>decideStabilization(make(),{approver:"QA",decision:"Prêt pour étape de qualification",comment:"OK"}),/non satisfaits/));
test("exige une preuve par critère évalué",()=>assert.throws(()=>updateReleaseGate(make(),"auditReviewed",{status:"Conforme",evidence:"",comment:"OK"}),/Preuve/));
test("permet une décision humaine après traitement de tous les critères",()=>{let r=make();for(const k of RELEASE_GATES)r=updateReleaseGate(r,k,{status:"Conforme",evidence:"EV-"+k,comment:"Vérifié"});r=decideStabilization(r,{approver:"QA manager",decision:"Prêt pour étape de qualification",comment:"Revue documentée"});assert.equal(r.status,"Clôturée")});
