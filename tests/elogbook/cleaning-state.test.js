import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync(new URL("../../js/09-users-permissions.js",import.meta.url),"utf8");
const linkStart=source.indexOf("function equipmentEntryMatches(entry,equipment){");
const start=source.indexOf("function getCleaningState(equipment){");
const end=source.indexOf("\n  function recomputeEquipmentCleanState",start);
if(linkStart<0||start<0||end<0)throw new Error("Fonctions de liaison/nettoyage introuvables.");
const link=source.slice(linkStart,start);
const fn=link+"\n"+source.slice(start,end);
function evaluate(db){return vm.runInNewContext(fn+"; getCleaningState",{db,Date,Set});}
const oldDate=new Date(Date.now()-3*86400000).toISOString();
test("cleaning_max_days=0 désactive le critère temporel",()=>{const db={settings:{company_structure:{"co::Production":{cleaning_max_days:0,cleaning_max_lots:0}}},entries:[]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:oldDate});assert.equal(state.daysRemaining,null);assert.equal(state.expired,false);});
test("une limite jours dépassée exige un nettoyage",()=>{const db={settings:{company_structure:{"co::Production":{cleaning_max_days:1,cleaning_max_lots:0}}},entries:[]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:oldDate});assert.equal(state.expired,true);assert.equal(state.state,"Nettoyage requis");});
test("le critère lots reste actif si le critère jours est désactivé",()=>{const now=new Date().toISOString();const db={settings:{company_structure:{"co::Production":{cleaning_max_days:0,cleaning_max_lots:1}}},entries:[{equipment_id:"eq",company_id:"co",equipment_code:"EQ-1",type:"Fabrication",batch:"LOT-1",realization_signed_at:now,performed_at:now,status:"En attente de vérification AQ"}]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:oldDate});assert.equal(state.daysRemaining,null);assert.equal(state.lotsRemaining,0);assert.equal(state.expired,true);});
test("la date ajustée est prise en compte sans dépasser le plafond structure",()=>{const valid=new Date(Date.now()+2*86400000).toISOString();const db={settings:{company_structure:{"co::Production":{cleaning_max_days:7,cleaning_max_lots:0}}},entries:[]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:oldDate,clean_valid_until:valid});assert.ok(state.daysRemaining>1.9&&state.daysRemaining<2.1);});

test("la validité démarre à la date réelle de fin du nettoyage majeur vérifié AQ",()=>{const end=new Date(Date.now()-2*86400000).toISOString();const start=new Date(Date.now()-20*86400000).toISOString();const db={settings:{company_structure:{"co::Production":{cleaning_max_days:10,cleaning_max_lots:0}}},entries:[{id:"clean-1",equipment_id:"eq",company_id:"co",equipment_code:"EQ-1",type:"Nettoyage équipement",cleaning_subtype:"major",performed_at:start,operation_end_at:end,realization_signed_at:start,verified_at:end,status:"Opération vérifiée AQ"}]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:start});assert.ok(state.daysRemaining>7.9&&state.daysRemaining<8.1);assert.equal(state.baseline.toISOString(),end);});
test("une date de début ou de déclaration ne remplace pas la date de fin manquante",()=>{const start=new Date(Date.now()-20*86400000).toISOString();const db={settings:{company_structure:{"co::Production":{cleaning_max_days:10,cleaning_max_lots:0}}},entries:[{id:"clean-2",equipment_id:"eq",company_id:"co",equipment_code:"EQ-1",type:"Nettoyage équipement",cleaning_subtype:"major",performed_at:start,realization_signed_at:start,verified_at:start,status:"Opération vérifiée AQ"}]};const state=evaluate(db)({id:"eq",company_id:"co",department:"Production",cleaning_tracking_started_at:start});assert.equal(state.baseline.toISOString(),start);assert.equal(state.expired,true);});
