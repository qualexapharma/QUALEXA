import test from "node:test";
import assert from "node:assert/strict";
import { createEventBus } from "../../src/integrations/shared-events/event-bus.js";
import { ok, fail } from "../../src/core/shared-components/result.js";
import { LEGACY_ELOGBOOK, assertLegacyBoundary } from "../../src/solutions/elogbook/services/legacy-boundary.js";
test("event bus subscribe/publish/unsubscribe",()=>{const bus=createEventBus();let seen=0;const off=bus.subscribe("sample",()=>seen++);assert.equal(bus.publish("sample",{}),1);off();assert.equal(bus.publish("sample",{}),0);assert.equal(seen,1);});
test("standard result contract",()=>{assert.deepEqual(ok(3),{ok:true,value:3,error:null});assert.equal(fail("E","bad").error.code,"E");});
test("legacy E-Logbook remains the active preserved boundary",()=>{assert.equal(LEGACY_ELOGBOOK.entry,"/index.html");assert.equal(LEGACY_ELOGBOOK.migrationStatus,"not-migrated");assert.equal(assertLegacyBoundary("elogbook"),LEGACY_ELOGBOOK);assert.throws(()=>assertLegacyBoundary("devi"));});
