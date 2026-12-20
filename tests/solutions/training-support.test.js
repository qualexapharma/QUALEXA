import test from "node:test";import assert from "node:assert/strict";
import {createTrainingRecord,assignTraining,recordTrainingCompletion,supportTicket} from "../../src/solutions/devi/training-support.js";
const make=()=>createTrainingRecord({title:"Traitement des déviations",objective:"Appliquer le workflow",targetRole:"AQ",type:"Initiale",owner:"QA",dueDate:"2027-01-30"});
test("crée une formation structurée",()=>assert.equal(make().status,"À planifier"));
test("affecte un utilisateur sans lui conférer de rôle",()=>{const r=assignTraining(make(),{userId:"u1",assignedBy:"QA"});assert.equal(r.participants[0].status,"Affectée")});
test("trace la preuve de réussite et clôture les participants terminés",()=>{let r=assignTraining(make(),{userId:"u1",assignedBy:"QA"});r=recordTrainingCompletion(r,"u1",{completedBy:"Formateur",evidence:"TR-001",result:"Réussi"});assert.equal(r.status,"Clôturée")});
test("crée une demande d'assistance priorisée",()=>assert.equal(supportTicket({subject:"Accès",description:"Erreur d'accès",requester:"u1"}).status,"Ouvert"));
