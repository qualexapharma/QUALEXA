import test from "node:test";
import assert from "node:assert/strict";
import { buildSeverityOccurrenceMatrix } from "../../src/solutions/riski/riski-matrix.js";
test("matrix groups risk items by severity and occurrence",()=>{const matrix=buildSeverityOccurrenceMatrix([{id:"1",severity:5,occurrence:2,detectability:3,initial_npr:30,failure_mode:"A"},{id:"2",severity:5,occurrence:2,detectability:2,initial_npr:20,failure_mode:"B"},{id:"3",severity:1,occurrence:1,detectability:1,initial_npr:1}]);assert.equal(matrix.rows[0][1].severity,5);assert.equal(matrix.rows[0][1].occurrence,2);assert.equal(matrix.rows[0][1].count,2);assert.equal(matrix.rows[4][0].count,1);});
test("matrix returns empty cells for an empty analysis",()=>{const matrix=buildSeverityOccurrenceMatrix([]);assert.equal(matrix.rows.length,5);assert.equal(matrix.rows.flat().reduce((n,c)=>n+c.count,0),0);});
