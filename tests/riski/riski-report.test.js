import test from "node:test";
import assert from "node:assert/strict";
import { buildRiskReportHtml } from "../../src/solutions/riski/riski-report.js";
test("PDF report contains the analysis, risk register and action evidence",()=>{const html=buildRiskReportHtml({analysis_number:"QR-2026-0001",title:"AMDEC remplissage",status:"draft",method:"amdec_developpee",objective:"Prévenir",scope:"Ligne 1",risks:[{failure_mode:"Sous-dosage",causes:["Pompe"],effects:["Lot non conforme"],severity:5,occurrence:2,detectability:3,initial_npr:30,actions:[{description:"Maintenance",responsible_name:"AQ",status:"completed",completion_evidence:"OT 123"}]}]});assert.match(html,/AMDEC remplissage/);assert.match(html,/NPR initial/);assert.match(html,/Justifications initiales S\/O\/D/);assert.match(html,/Maintenance/);assert.match(html,/OT 123/);});
test("PDF report escapes user-controlled HTML",()=>{const html=buildRiskReportHtml({title:"<script>alert(1)</script>",risks:[]});assert.doesNotMatch(html,/<script>alert\(1\)<\/script>/);assert.match(html,/&lt;script&gt;/);});

test("PDF report includes persisted review dates, conclusions and checklist completion", () => {
  const html = buildRiskReportHtml({
    title: "Analyse qualité",
    risks: [],
    reviews: [{ reviewed_at: "2026-12-22T09:00:00Z", reviewer_name: "Responsable AQ", conclusion: "Mesures maintenues.", confirmed_item_ids: ["scope", "references"], checklist_snapshot: [{ id: "scope" }, { id: "references" }, { id: "risk:r1" }] }]
  });
  assert.match(html, /Historique des réexamens/);
  assert.match(html, /Responsable AQ/);
  assert.match(html, /Mesures maintenues/);
  assert.match(html, /2 \/ 3/);
});
