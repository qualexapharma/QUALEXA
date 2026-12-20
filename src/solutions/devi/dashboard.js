/** DEVI 1.25 — Indicateurs calculés, sans mutation des dossiers. */
const isClosed=d=>["Clôturée","Annulée"].includes(d.status);
const day=v=>String(v||"").slice(0,10);
export function filterDeviations(records=[],f={}){return records.filter(d=>(!f.companyId||d.companyId===f.companyId)&&(!f.structureId||d.structureId===f.structureId)&&(!f.department||d.department===f.department)&&(!f.product||d.product===f.product)&&(!f.severity||d.risk?.severity===f.severity)&&(!f.status||d.status===f.status)&&(!f.from||day(d.createdAt)>=f.from)&&(!f.to||day(d.createdAt)<=f.to))}
export function buildDashboard({events=[],incidents=[],deviations=[],today=new Date().toISOString().slice(0,10),filters={}}={}){
 const ds=filterDeviations(deviations,filters),es=events.filter(e=>(!filters.companyId||e.companyId===filters.companyId)&&(!filters.structureId||e.structureId===filters.structureId)&&(!filters.from||day(e.createdAt)>=filters.from)&&(!filters.to||day(e.createdAt)<=filters.to));
 const actions=ds.flatMap(d=>(d.actions||[]).map(a=>({...a,deviationId:d.id}))),containments=ds.flatMap(d=>(d.containment||[]).map(a=>({...a,deviationId:d.id})));
 const overdue=(items,terminal)=>items.filter(x=>x.dueDate&&x.dueDate<today&&!terminal.includes(x.status));
 return {generatedAt:new Date().toISOString(),filters:{...filters},kpis:{events:es.length,incidentsOpen:incidents.filter(i=>!["Clôturé","Clôturée"].includes(i.status)).length,deviationsOpen:ds.filter(d=>!isClosed(d)).length,criticalOpen:ds.filter(d=>d.risk?.severity==="Critique"&&!isClosed(d)).length,closed:ds.filter(d=>d.status==="Clôturée").length,overdueActions:overdue(actions,["Vérifiée","Annulée"]).length,overdueContainments:overdue(containments,["Vérifiée","Rejetée"]).length},severity:Object.fromEntries(["Mineure","Majeure","Critique","Non évaluée"].map(s=>[s,ds.filter(d=>(d.risk?.severity||"Non évaluée")===s).length]))};
}
