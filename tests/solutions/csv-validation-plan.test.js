import test from "node:test";import assert from "node:assert/strict";
import {createValidationCase,recordTestExecution,reviewValidationCase,validationSummary} from "../../src/solutions/devi/csv-validation-plan.js";
const make=()=>createValidationCase({id:"TC-001",requirement:"REQ-001",objective:"Vérifier les habilitations",steps:["Se connecter","Tenter accès"],expectedResult:"Accès refusé",owner:"QA"});
test("crée un cas traçable à partir d'une exigence",()=>assert.equal(make().status,"À tester"));
test("impose une preuve pour un test réussi",()=>assert.throws(()=>recordTestExecution(make(),{status:"Réussi",actualResult:"OK",executedBy:"Testeur"}),/preuve/));
test("lie un échec à une anomalie ou déviation",()=>assert.throws(()=>recordTestExecution(make(),{status:"Échoué",actualResult:"Accès autorisé",executedBy:"Testeur"}),/déviation/));
test("enregistre exécution et revue distinctement",()=>{const c=recordTestExecution(make(),{status:"Réussi",actualResult:"Accès refusé",executedBy:"Testeur",evidence:["EV-01"]});const r=reviewValidationCase(c,{reviewer:"QA",comment:"Preuve revue"});assert.ok(r.review);assert.equal(r.status,"Réussi")});
test("résume les résultats sans masquer les échecs",()=>{const s=validationSummary([make()]);assert.equal(s.unresolved,1);assert.equal(s.allPassed,false)});
