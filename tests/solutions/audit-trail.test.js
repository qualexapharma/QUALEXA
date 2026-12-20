import test from "node:test";import assert from "node:assert/strict";
import {appendAuditEntry,verifyAuditChain,filterAuditEntries} from "../../src/solutions/devi/audit-trail.js";
test("chaîne de journal séquentielle",()=>{let a=[];a=appendAuditEntry(a,{entityType:"DEV",entityId:"DEV-1",action:"CREATED",actor:"AQ"});a=appendAuditEntry(a,{entityType:"DEV",entityId:"DEV-1",action:"APPROVED",actor:"AQ2"});assert.equal(verifyAuditChain(a).valid,true);assert.equal(a[1].previousHash,a[0].hash)});
test("altération détectée",()=>{const a=appendAuditEntry([],{entityType:"DEV",entityId:"DEV-2",action:"CREATED",actor:"AQ"});a[0].actor="Autre";assert.equal(verifyAuditChain(a).valid,false)});
test("filtrage par dossier",()=>{let a=[];a=appendAuditEntry(a,{entityType:"DEV",entityId:"DEV-3",action:"CREATED",actor:"AQ"});a=appendAuditEntry(a,{entityType:"DEV",entityId:"DEV-4",action:"UPDATED",actor:"AQ2"});assert.equal(filterAuditEntries(a,{entityId:"DEV-3"}).length,1)});
test("acteur obligatoire",()=>assert.throws(()=>appendAuditEntry([],{entityType:"DEV",entityId:"1",action:"X"}),/acteur/));
