import test from "node:test";
import assert from "node:assert/strict";
import {CONTAINMENT_TYPES,addContainmentMeasure,updateContainmentMeasure,verifyContainmentMeasure} from "../../src/solutions/devi/containment.js";

const dossier=()=>({number:"DEV-2026-0001",containment:[],history:[]});
const measure={type:CONTAINMENT_TYPES[0],description:"Identifier et isoler les unités potentiellement concernées.",owner:"Responsable AQ",dueDate:"2026-12-22"};
test("création attribuée : mesure initialement non exécutée",()=>{
 const result=addContainmentMeasure(dossier(),measure,{actor:"AQ"});
 assert.equal(result.containment[0].status,"À réaliser");
 assert.equal(result.containment[0].completedAt,null);
 assert.equal(result.history[0].action,"CONTAINMENT_CREATED");
});
test("création refuse les champs essentiels manquants",()=>{
 assert.throws(()=>addContainmentMeasure(dossier(),{...measure,dueDate:"22/12/2026"},{actor:"AQ"}),/échéance/);
 assert.throws(()=>addContainmentMeasure(dossier(),measure,{actor:" "}),/identifié/);
});
test("exécution exige un compte rendu et conserve les preuves",()=>{
 const created=addContainmentMeasure(dossier(),measure,{actor:"AQ"});
 const started=updateContainmentMeasure(created,created.containment[0].id,{status:"En cours",actor:"Opérateur"});
 assert.throws(()=>updateContainmentMeasure(started,created.containment[0].id,{status:"Réalisée — vérification requise",actor:"Opérateur"}),/compte rendu/);
 const completed=updateContainmentMeasure(started,created.containment[0].id,{status:"Réalisée — vérification requise",actor:"Opérateur",comment:"Zone isolée et identifiée.",evidence:[{name:"photo-zone.jpg"}]});
 assert.equal(completed.containment[0].evidence.length,1);
 assert.equal(completed.containment[0].status,"Réalisée — vérification requise");
});
test("vérification AQ distincte, efficace ou inefficace",()=>{
 const created=addContainmentMeasure(dossier(),measure,{actor:"AQ"});
 const completed=updateContainmentMeasure(created,created.containment[0].id,{status:"Réalisée — vérification requise",actor:"Opérateur",comment:"Mesure exécutée."});
 assert.throws(()=>verifyContainmentMeasure(completed,created.containment[0].id,{verifiedBy:"AQ",decision:"Efficace",comment:""}),/commentaire/);
 const verified=verifyContainmentMeasure(completed,created.containment[0].id,{verifiedBy:"AQ",decision:"Inefficace",comment:"Les unités ne sont pas toutes isolées."});
 assert.equal(verified.containment[0].status,"Rejetée");
 assert.equal(verified.containment[0].verification.decision,"Inefficace");
});
test("une mesure non exécutée ne peut pas être vérifiée",()=>{
 const created=addContainmentMeasure(dossier(),measure,{actor:"AQ"});
 assert.throws(()=>verifyContainmentMeasure(created,created.containment[0].id,{verifiedBy:"AQ",decision:"Efficace",comment:"Vérifié."}),/réalisée/);
});

test("une action immédiate peut être enregistrée sans description complémentaire",()=>{
 const result=addContainmentMeasure(dossier(),{type:CONTAINMENT_TYPES[0],owner:"Responsable AQ",dueDate:"2026-12-22"},{actor:"AQ"});
 assert.equal(result.containment[0].description,"");
 assert.equal(result.containment[0].status,"À réaliser");
});
