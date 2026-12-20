import test from "node:test";import assert from "node:assert/strict";
import {createAiRequest,recordAiSuggestion,reviewAiSuggestion} from "../../src/solutions/devi/ai-assistance.js";
const req=()=>createAiRequest({task:"completeness-check",dossierId:"DEV-1",input:{description:"Écart observé"},requestedBy:"AQ"});
test("crée une demande sur une tâche autorisée",()=>assert.equal(req().status,"À analyser"));
test("bloque les décisions qualité autonomes",()=>assert.throws(()=>createAiRequest({task:"set-severity",dossierId:"DEV-1",requestedBy:"IA"})));
test("trace la suggestion et le modèle sans application automatique",()=>{const r=recordAiSuggestion(req(),{content:"Préciser le lot concerné",model:"modèle-test"});assert.equal(r.applied,false);assert.equal(r.status,"À vérifier par un utilisateur")});
test("exige une revue humaine et ne modifie jamais automatiquement le dossier",()=>{const r=recordAiSuggestion(req(),{content:"Question utile",model:"modèle-test"});const v=reviewAiSuggestion(r,{reviewer:"AQ",decision:"Acceptée comme aide",comment:"À reprendre après vérification"});assert.equal(v.applied,false);assert.equal(v.status,"Vérifiée — saisie manuelle requise")});
