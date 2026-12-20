import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";

const source=fs.readFileSync(new URL("../js/03-supplementary-registers.js",import.meta.url),"utf8");
const start=source.indexOf("  function inventorySign");
const end=source.indexOf("  function exportBusinessCsv",start);
assert.ok(start>=0&&end>start,"inventory movement ledger helpers must exist in the application source");
const helperSource=source.slice(start,end);
function ledger(db){
  const context={db};
  vm.createContext(context);
  vm.runInContext(helperSource,context);
  return context;
}
const reagent={inventory_kind:"reagent",company_id:"C1",structure_id:"S1",article_designation:"Ethanol 96%",article_reference:"LOT-01",article_unit:"L"};
const spare={inventory_kind:"spare",company_id:"C1",structure_id:"S1",article_designation:"Joint torique",article_reference:"REF-JT-01",article_unit:"pièce"};

test("stock réactif : seuls les mouvements vérifiés AQ de la même désignation/lot/unité sont comptabilisés",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[
    {...reagent,status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:"100"},
    {...reagent,status:"Vérifiée AQ",movement_type:"Consommation",movement_quantity:"20"},
    {...reagent,status:"Brouillon",movement_type:"Consommation",movement_quantity:"15"},
    {...reagent,article_reference:"LOT-02",status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:"50"},
    {...reagent,status:"Vérifiée AQ",movement_type:"Retour de consommation",movement_quantity:"5"}
  ]});
  assert.equal(ctx.inventoryStockForMovement("reagent",reagent),85);
});

test("inventaire remplace le solde calculé et quarantaine/libération ne modifient pas la quantité",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[
    {...reagent,status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:100},
    {...reagent,status:"Vérifiée AQ",movement_type:"Consommation",movement_quantity:20},
    {...reagent,status:"Vérifiée AQ",movement_type:"Mise en quarantaine",movement_quantity:1},
    {...reagent,status:"Vérifiée AQ",movement_type:"Inventaire",movement_quantity:72},
    {...reagent,status:"Vérifiée AQ",movement_type:"Libération",movement_quantity:1}
  ]});
  assert.equal(ctx.inventoryStockForMovement("reagent",reagent),72);
  assert.equal(ctx.inventorySign("reagent","Mise en quarantaine"),2);
});

test("retour d'une pièce non utilisée augmente le stock des pièces",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[
    {...spare,status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:3},
    {...spare,status:"Vérifiée AQ",movement_type:"Sortie pour intervention",movement_quantity:2},
    {...spare,status:"Vérifiée AQ",movement_type:"Retour de pièce non utilisée",movement_quantity:1}
  ]});
  assert.equal(ctx.inventoryStockForMovement("spare",spare),2);
});

test("les mouvements sortants et entrants ont les signes attendus",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[]});
  assert.equal(ctx.inventorySign("reagent","Consommation"),-1);
  assert.equal(ctx.inventorySign("reagent","Réception"),1);
  assert.equal(ctx.inventorySign("spare","Installation sur équipement"),-1);
  assert.equal(ctx.inventorySign("spare","Retour de pièce non utilisée"),1);
});

test("les stocks sont isolés par structure, lot et unité",()=>{
  const ctx=ledger({reagents:[],spare_parts:[],entries:[
    {...reagent,status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:10},
    {...reagent,structure_id:"S2",status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:20},
    {...reagent,article_reference:"LOT-02",status:"Vérifiée AQ",movement_type:"Réception",movement_quantity:30}
  ]});
  assert.equal(ctx.inventoryStockForMovement("reagent",reagent),10);
});
