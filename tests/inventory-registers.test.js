import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync(new URL("../js/03-supplementary-registers.js",import.meta.url),"utf8");
const start=source.indexOf("  function inventoryKindForRegister");
const end=source.indexOf("  function renderInventoryCatalog",start);
assert.ok(start>=0&&end>start,"inventory ledger helpers must exist in the application source");
const helperSource=source.slice(start,end);
function ledger(db){
  const context={db};
  vm.createContext(context);
  vm.runInContext(helperSource,context);
  return context;
}

test("stock réactif : seules les opérations vérifiées AQ sont comptabilisées",()=>{
  const ctx=ledger({reagents:[{id:"R1",opening_quantity:100}],spare_parts:[],entries:[
    {inventory_kind:"reagent",article_id:"R1",status:"Vérifiée AQ",movement_type:"Consommation",movement_quantity:"20"},
    {inventory_kind:"reagent",article_id:"R1",status:"Brouillon",movement_type:"Consommation",movement_quantity:"15"},
    {inventory_kind:"reagent",article_id:"R1",status:"Vérifiée AQ",movement_type:"Retour de consommation",movement_quantity:"5"}
  ]});
  assert.equal(ctx.inventoryStock("reagent","R1"),85);
});

test("inventaire remplace le solde calculé et quarantaine/libération ne modifient pas la quantité",()=>{
  const ctx=ledger({reagents:[{id:"R2",opening_quantity:100}],spare_parts:[],entries:[
    {inventory_kind:"reagent",article_id:"R2",status:"Vérifiée AQ",movement_type:"Consommation",movement_quantity:20},
    {inventory_kind:"reagent",article_id:"R2",status:"Vérifiée AQ",movement_type:"Mise en quarantaine",movement_quantity:1},
    {inventory_kind:"reagent",article_id:"R2",status:"Vérifiée AQ",movement_type:"Inventaire",movement_quantity:72},
    {inventory_kind:"reagent",article_id:"R2",status:"Vérifiée AQ",movement_type:"Libération",movement_quantity:1}
  ]});
  assert.equal(ctx.inventoryStock("reagent","R2"),72);
  assert.equal(ctx.inventorySign("reagent","Mise en quarantaine"),2);
});

test("retour d'une pièce non utilisée augmente le stock des pièces",()=>{
  const ctx=ledger({reagents:[],spare_parts:[{id:"P1",opening_quantity:3}],entries:[
    {inventory_kind:"spare",article_id:"P1",status:"Vérifiée AQ",movement_type:"Sortie pour intervention",movement_quantity:2},
    {inventory_kind:"spare",article_id:"P1",status:"Vérifiée AQ",movement_type:"Retour de pièce non utilisée",movement_quantity:1}
  ]});
  assert.equal(ctx.inventoryStock("spare","P1"),2);
});

test("les mouvements sortants et entrants ont les signes attendus",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[]});
  assert.equal(ctx.inventorySign("reagent","Consommation"),-1);
  assert.equal(ctx.inventorySign("reagent","Réception"),1);
  assert.equal(ctx.inventorySign("spare","Installation sur équipement"),-1);
  assert.equal(ctx.inventorySign("spare","Retour de pièce non utilisée"),1);
});
