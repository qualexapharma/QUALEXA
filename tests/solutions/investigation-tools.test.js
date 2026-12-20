import test from "node:test";
import assert from "node:assert/strict";
import {createInvestigation,addInvestigationEntry,updateInvestigation} from "../../src/solutions/devi/investigation-tools.js";
const make=(id="ishikawa")=>createInvestigation(id,{title:"Analyse",problem:"Écart observé",createdBy:"Investigateur"});
test("création et rejet méthode inconnue",()=>{assert.equal(make().entries.length,0);assert.throws(()=>make("amdec"),/inconnue/)});
test("Ishikawa conserve la branche 6M",()=>{const u=addInvestigationEntry(make(),{group:"Matériel",content:"Sonde instable"},{actor:"AQ"});assert.equal(u.entries[0].group,"Matériel")});
test("5 Why et arbre permettent plusieurs niveaux",()=>{for(const id of ["five-why","causal-tree"]){const a=addInvestigationEntry(make(id),{content:"Cause A"},{actor:"AQ"});const b=addInvestigationEntry(a,{content:"Cause B",parentId:a.entries[0].id},{actor:"AQ"});assert.equal(b.entries[1].parentId,b.entries[0].id)}});
test("chronologie et QQOQCCP contrôlent leurs champs",()=>{assert.throws(()=>addInvestigationEntry(make("timeline"),{content:"Événement",date:"hier"},{actor:"AQ"}),/Date/);assert.throws(()=>addInvestigationEntry(make("qqoqccp"),{content:"Réponse",dimension:"Autre"},{actor:"AQ"}),/Dimension/)});
test("analyse terminée exige une conclusion",()=>{assert.throws(()=>updateInvestigation(make(),{status:"Analyse terminée",actor:"AQ"}),/conclusion/)})
test("la création d'un espace ne nécessite plus de titre ni de problème saisis",()=>{
 const investigation=createInvestigation("ishikawa",{createdBy:"Utilisateur CORE"});
 assert.equal(investigation.title,"Ishikawa 5M / 6M");
 assert.equal(investigation.createdBy,"Utilisateur CORE");
});
