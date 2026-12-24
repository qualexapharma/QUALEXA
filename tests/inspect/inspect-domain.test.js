import test from "node:test";
import assert from "node:assert/strict";
import { validateChecklist, nextReference, createRealization } from "../../src/solutions/inspect/inspect-domain.js";
const model={title:"Inspection des locaux",mode:"standard",columns:["Point","Constat","Résultat"],chapters:[{title:"Locaux",items:[{label:"État général"}]}]};
test("valide un modèle structuré et conserve les colonnes communes",()=>{const result=validateChecklist(model);assert.equal(result.valid,true);assert.deepEqual(result.model.columns,model.columns);});
test("refuse un modèle sans titre ou sans chapitre",()=>{assert.equal(validateChecklist({...model,title:"",chapters:[]}).valid,false);});
test("numérote séparément les audits et inspections",()=>{const records=[{reference:"AUD-2026-0003"},{reference:"INS-2026-0008"}];assert.equal(nextReference("audit",2026,records),"AUD-2026-0004");assert.equal(nextReference("inspection",2026,records),"INS-2026-0009");});
test("fige une copie du modèle dans la réalisation",()=>{const record=createRealization({type:"inspection",model,metadata:{site:"Site A"},existing:[],now:new Date("2026-12-24T10:00:00Z")});model.title="Modèle modifié";assert.equal(record.modelSnapshot.title,"Inspection des locaux");assert.equal(record.reference,"INS-2026-0001");assert.equal(record.responses.length,1);});

test("refuse les colonnes vides, dupliquées et les chapitres sans point",()=>{
 assert.equal(validateChecklist({...model,columns:[]}).valid,false);
 assert.equal(validateChecklist({...model,columns:["Point","point"]}).valid,false);
 assert.equal(validateChecklist({...model,chapters:[{title:"Locaux",items:[]}]}).valid,false);
});
test("les modèles modifiés peuvent recevoir une nouvelle version sans changer les instantanés",()=>{
 const original=createRealization({type:"audit",model,existing:[],now:new Date("2026-12-24T10:00:00Z")});
 const edited={...model,title:"Modèle version 2",version:2};
 assert.equal(original.modelSnapshot.title,"Inspection des locaux");
 assert.equal(edited.version,2);
});
