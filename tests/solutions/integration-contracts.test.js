import test from "node:test";import assert from "node:assert/strict";
import {defineIntegration,approveIntegration,integrationReadiness} from "../../src/solutions/devi/integration-contracts.js";
const make=()=>defineIntegration("CAPA",{direction:"bidirectionnel",dataTypes:["action-handoff","status-return"],owner:"AQ",purpose:"Transfert et suivi des actions"});
test("définit un contrat sans activer l'intégration",()=>{const c=make();assert.equal(c.enabled,false);assert.equal(c.status,"À spécifier")});
test("refuse une cible ou un type de données non autorisé",()=>{assert.throws(()=>defineIntegration("ERP",{direction:"entrant",dataTypes:["x"],owner:"AQ",purpose:"x"}));assert.throws(()=>defineIntegration("CAPA",{direction:"entrant",dataTypes:["signature"],owner:"AQ",purpose:"x"}))});
test("sépare approbation de conception et activation",()=>{const c=approveIntegration(make(),{approver:"QA Manager",comment:"Contrat revu"});assert.equal(c.enabled,false);assert.equal(c.status,"Approuvé pour conception")});
test("liste les prérequis techniques et validation manquants",()=>{const r=integrationReadiness({status:"Approuvé pour conception",readiness:{mapping:true}});assert.equal(r.ready,false);assert.ok(r.missing.includes("validation"))});
