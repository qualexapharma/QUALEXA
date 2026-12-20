import test from "node:test";import assert from "node:assert/strict";
import {createAction,updateAction,requestActionExtension,decideActionExtension} from "../../src/solutions/devi/actions.js";
const base=()=>({causes:[{id:"c1"}],actions:[],history:[]});
const make=()=>createAction(base(),{type:"Corrective",description:"Remplacer la sonde",owner:"Maintenance",dueDate:"2027-01-15",causeIds:["c1"],actor:"AQ"});
test("création action et lien cause",()=>assert.equal(make().actions[0].causeIds[0],"c1"));
test("réalisation exige compte rendu",()=>{const d=make();assert.throws(()=>updateAction(d,d.actions[0].id,{status:"Terminée — vérification requise",actor:"Maintenance"}),/Compte rendu/)});
test("exécution conserve auteur et compte rendu",()=>{const d=make(),u=updateAction(d,d.actions[0].id,{status:"Terminée — vérification requise",actor:"Maintenance",comment:"Travail réalisé"});assert.equal(u.actions[0].execution.completedBy,"Maintenance")});
test("prolongation approuvée change date sans écraser l'originale",()=>{const d=make(),u=requestActionExtension(d,d.actions[0].id,{newDueDate:"2027-01-22",reason:"Pièce indisponible",requestedBy:"Maintenance"}),e=u.actions[0].extensions[0],v=decideActionExtension(u,d.actions[0].id,e.id,{decision:"Approuvée",approver:"AQ",comment:"Motif accepté"});assert.equal(v.actions[0].originalDueDate,"2027-01-15");assert.equal(v.actions[0].dueDate,"2027-01-22")});
test("annulation justifiée et vérification séparée",()=>{const d=make();assert.throws(()=>updateAction(d,d.actions[0].id,{status:"Annulée",actor:"AQ"}),/Motif/);assert.throws(()=>updateAction(d,d.actions[0].id,{status:"Vérifiée",actor:"AQ"}),/efficacité/)});
