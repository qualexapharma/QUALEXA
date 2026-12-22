/**
 * Construit les indicateurs de pilotage d'un portefeuille d'analyses Q-RISKI.
 * Les indicateurs sont calculés à partir des dossiers déjà accessibles à l'utilisateur.
 */
export function summarizeRiskPortfolio(analyses = []) {
  const list = Array.isArray(analyses) ? analyses : [];
  const countByStatus = Object.fromEntries(["draft","in_review","approved","closed","archived"].map(status => [status,list.filter(item => item.status === status).length]));
  const countByMethod = Object.fromEntries(["amdec_simple","amdec_developpee"].map(method => [method,list.filter(item => item.method === method).length]));
  const risks = list.flatMap(item => (Array.isArray(item.risks) ? item.risks : []).map(risk => ({...risk,analysisId:item.id,analysisTitle:item.title})));
  const overdueActions = risks.flatMap(risk => (risk.actions || []).filter(action => action.due_date && new Date(action.due_date).getTime() < Date.now() && !["completed","verified","cancelled"].includes(action.status)));
  return Object.freeze({
    totalAnalyses:list.length,
    activeAnalyses:countByStatus.draft+countByStatus.in_review+countByStatus.approved,
    countByStatus:Object.freeze(countByStatus),
    countByMethod:Object.freeze(countByMethod),
    totalRisks:risks.length,
    risksWithResidualScore:risks.filter(risk => Number.isInteger(Number(risk.residual_npr))).length,
    overdueActions:overdueActions.length,
    highestInitialNpr:risks.reduce((max,risk)=>Math.max(max,Number(risk.initial_npr)||0),0)
  });
}

/**
 * Filtre localement les analyses déjà chargées sans élargir le périmètre d'accès serveur.
 * Les filtres texte, méthode, statut et date sont cumulés.
 */
export function filterRiskAnalyses(analyses = [], filters = {}) {
  const query=String(filters.query||"").trim().toLocaleLowerCase("fr");
  const method=String(filters.method||"");
  const status=String(filters.status||"");
  const from=filters.from?new Date(String(filters.from)+"T00:00:00").getTime():null;
  const to=filters.to?new Date(String(filters.to)+"T23:59:59.999").getTime():null;
  return (Array.isArray(analyses)?analyses:[]).filter(item=>{
    const searchable=[item.analysis_number,item.title,item.process_name,item.department].map(value=>String(value||"").toLocaleLowerCase("fr"));
    const updated=item.updated_at?new Date(item.updated_at).getTime():null;
    return (!query||searchable.some(value=>value.includes(query)))
      &&(!method||item.method===method)
      &&(!status||item.status===status)
      &&(from===null||(updated!==null&&updated>=from))
      &&(to===null||(updated!==null&&updated<=to));
  });
}
