/** DEVI 1.26 — Indicateurs calculés à partir des dossiers enregistrés. */
const isClosed=d=>d.status==="Clôturée";
const day=v=>String(v||"").slice(0,10);
const monthOf=v=>/^\d{4}-\d{2}/.test(String(v||""))?String(v).slice(0,7):"Date inconnue";
const CLASSIFICATIONS=["Mineure","Majeure","Critique","Non évaluée"];
const FIVE_M=["Main-d’œuvre","Matériel","Méthode","Matière","Milieu"];
const normalize5M=value=>{
 const v=String(value||"").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g,"");
 if(/main|personnel|operateur|homme/.test(v))return "Main-d’œuvre";
 if(/machine|materiel|equipement|outil/.test(v))return "Matériel";
 if(/methode|procedure|process|instruction/.test(v))return "Méthode";
 if(/matiere|materiau|composant|produit/.test(v))return "Matière";
 if(/milieu|environnement|locaux|temperature/.test(v))return "Milieu";
 return null;
};
export function filterDeviations(records=[],f={}){return records.filter(d=>(!f.companyId||d.companyId===f.companyId)&&(!f.structureId||d.structureId===f.structureId)&&(!f.department||d.department===f.department)&&(!f.product||d.product===f.product)&&(!f.severity||d.risk?.severity===f.severity)&&(!f.status||d.status===f.status)&&(!f.from||day(d.createdAt)>=f.from)&&(!f.to||day(d.createdAt)<=f.to))}
export function buildDashboard({events=[],incidents=[],deviations=[],today=new Date().toISOString().slice(0,10),filters={}}={}){
 const ds=filterDeviations(deviations,filters),es=events.filter(e=>(!filters.companyId||e.companyId===filters.companyId)&&(!filters.structureId||e.structureId===filters.structureId)&&(!filters.from||day(e.createdAt)>=filters.from)&&(!filters.to||day(e.createdAt)<=filters.to));
 const actions=ds.flatMap(d=>(d.actions||[]).map(a=>({...a,deviationId:d.id}))),containments=ds.flatMap(d=>(d.containment||[]).map(a=>({...a,deviationId:d.id})));
 const overdue=(items,terminal)=>items.filter(x=>x.dueDate&&x.dueDate<today&&!terminal.includes(x.status));
 const months=[...new Set(ds.map(d=>monthOf(d.observedAt||d.createdAt)))].filter(x=>x!=="Date inconnue").sort();
 const monthly=months.map(month=>{
  const records=ds.filter(d=>monthOf(d.observedAt||d.createdAt)===month),total=records.length;
  const classifications=Object.fromEntries(CLASSIFICATIONS.map(c=>[c,total?records.filter(d=>(d.finalClassification||d.risk?.severity||"Non évaluée")===c).length/total*100:0]));
  const closed=records.filter(isClosed).length;
  return {month,total,classifications,closed,closureRate:total?closed/total*100:0};
 });
 const causeCounts=Object.fromEntries(FIVE_M.map(x=>[x,0]));
 for(const d of ds){
  const groups=[];
  for(const inv of d.investigations||[])for(const entry of inv.entries||[])groups.push(entry.group);
  for(const cause of d.causes||[])groups.push(cause.group||cause.family||cause.fiveM);
  for(const group of new Set(groups.map(normalize5M).filter(Boolean)))causeCounts[group]++;
 }
 const causeTotal=Object.values(causeCounts).reduce((a,b)=>a+b,0);
 const causes5M=Object.fromEntries(FIVE_M.map(k=>[k,{count:causeCounts[k],rate:causeTotal?causeCounts[k]/causeTotal*100:0}]));
 return {generatedAt:new Date().toISOString(),filters:{...filters},kpis:{events:es.length,incidentsOpen:incidents.filter(i=>!["Clôturé","Clôturée"].includes(i.status)).length,deviationsOpen:ds.filter(d=>!isClosed(d)&&d.status!=="Annulée").length,criticalOpen:ds.filter(d=>(d.finalClassification||d.risk?.severity)==="Critique"&&!isClosed(d)).length,closed:ds.filter(isClosed).length,closureRate:ds.length?ds.filter(isClosed).length/ds.length*100:0,overdueActions:overdue(actions,["Vérifiée","Annulée"]).length,overdueContainments:overdue(containments,["Vérifiée","Rejetée"]).length},severity:Object.fromEntries(CLASSIFICATIONS.map(s=>[s,ds.filter(d=>(d.finalClassification||d.risk?.severity||"Non évaluée")===s).length])),monthly,causes5M,classificationLabels:CLASSIFICATIONS,fiveMLabels:FIVE_M};
}
