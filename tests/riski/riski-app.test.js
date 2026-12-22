import test from "node:test";
import assert from "node:assert/strict";
import { mountQRiski, Q_RISKI_VERSION } from "../../src/solutions/riski/riski-app.js";
test("Q-RISKI exposes V1.16 after the governance lots",()=>{assert.equal(Q_RISKI_VERSION,"1.16");});
test("mountQRiski rejects a missing root",()=>{assert.throws(()=>mountQRiski(null),{name:"TypeError",message:"Q_RISKI_ROOT_REQUIRED"});});
