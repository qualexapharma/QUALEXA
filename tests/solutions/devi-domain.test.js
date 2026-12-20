import test from "node:test";
import assert from "node:assert/strict";
import {DEFAULT_GOD,calculateRisk,nextNumber} from "../../src/solutions/devi/devi-domain.js";

test("la grille G x O x D est fournie par défaut",()=>{
 assert.equal(DEFAULT_GOD.scales.G.length,5);
 assert.equal(DEFAULT_GOD.scales.O.length,5);
 assert.equal(DEFAULT_GOD.scales.D.length,5);
 assert.deepEqual(calculateRisk({G:2,O:3,D:2}),{G:2,O:3,D:2,npr:12,severity:"Mineure"});
});
test("la criticité suit les seuils configurés",()=>{
 const grid={...DEFAULT_GOD,thresholds:[{min:1,max:10,severity:"Mineure"},{min:11,max:50,severity:"Majeure"},{min:51,max:125,severity:"Critique"}]};
 assert.equal(calculateRisk({G:3,O:3,D:2},grid).severity,"Majeure");
 assert.equal(calculateRisk({G:5,O:5,D:3},grid).severity,"Critique");
});
test("les cotations invalides sont refusées",()=>{
 assert.throws(()=>calculateRisk({G:0,O:2,D:2}),/invalides/);
 assert.throws(()=>calculateRisk({G:6,O:2,D:2}),/invalides/);
});
test("la numérotation est séquentielle par préfixe et année",()=>{
 const year=new Date().getFullYear();
 assert.equal(nextNumber("DEV",[{number:"DEV-"+year+"-0001"}]),"DEV-"+year+"-0002");
});


import {validateEventDeclaration} from "../../src/solutions/devi/devi-domain.js";

test("une déclaration valide est acceptée",()=>{
 const errors=validateEventDeclaration({
  observedAt:"2026-12-20T10:30",
  companyId:"MERINAL",
  structureId:"M1",
  description:"Écart observé pendant une opération de fabrication.",
  orientation:"incident"
 },{now:new Date("2026-12-20T12:00:00").getTime()});
 assert.deepEqual(errors,[]);
});

test("les champs minimaux manquants sont signalés",()=>{
 const errors=validateEventDeclaration({
  observedAt:"",
  companyId:" ",
  structureId:"",
  description:"Court",
  orientation:"autre"
 },{now:new Date("2026-12-20T12:00:00").getTime()});
 assert.equal(errors.length,5);
});

test("une observation future ou une date invalide est refusée",()=>{
 const base={companyId:"MERINAL",structureId:"M1",description:"Description suffisamment détaillée.",orientation:"incident"};
 assert.match(validateEventDeclaration({...base,observedAt:"2026-12-20T15:00"},{now:new Date("2026-12-20T12:00").getTime()})[0],/futur/);
 assert.match(validateEventDeclaration({...base,observedAt:"invalid"},{now:new Date("2026-12-20T12:00").getTime()})[0],/invalide/);
});
