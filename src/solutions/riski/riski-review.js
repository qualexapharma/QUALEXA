/**
 * Calcule la prochaine échéance de réexamen à partir d'une date et d'un intervalle approuvé.
 * L'intervalle doit être un nombre entier positif de jours.
 */
export function calculateNextReviewDate(lastReviewDate,intervalDays) {
  const date=new Date(lastReviewDate);
  const days=Number(intervalDays);
  if(Number.isNaN(date.getTime())||!Number.isInteger(days)||days<1||days>3650)throw new RangeError("QRI_REVIEW_INTERVAL_INVALID");
  date.setUTCDate(date.getUTCDate()+days);
  return date.toISOString();
}

/**
 * Détermine si une analyse doit être réexaminée à la date de référence fournie.
 * Les analyses clôturées ou archivées ne sont pas signalées comme en retard.
 */
export function getReviewState(analysis,referenceDate=new Date()) {
  if(["closed","archived"].includes(analysis?.status))return {state:"not_applicable",dueAt:analysis?.next_review_at||null};
  if(!analysis?.next_review_at)return {state:"not_scheduled",dueAt:null};
  const due=new Date(analysis.next_review_at),reference=new Date(referenceDate);
  if(Number.isNaN(due.getTime())||Number.isNaN(reference.getTime()))throw new RangeError("QRI_REVIEW_DATE_INVALID");
  const dueDay=Date.UTC(due.getUTCFullYear(),due.getUTCMonth(),due.getUTCDate());
  const referenceDay=Date.UTC(reference.getUTCFullYear(),reference.getUTCMonth(),reference.getUTCDate());
  const daysRemaining=Math.round((dueDay-referenceDay)/86400000);
  return {state:daysRemaining<0?"overdue":daysRemaining===0?"due_today":"scheduled",dueAt:due.toISOString(),daysRemaining};
}

/**
 * Prépare les données d'un réexamen et refuse une date future ou une conclusion vide.
 * Cette fonction ne modifie aucune donnée persistée.
 */
export function validateReviewRecord({reviewedAt,intervalDays,conclusion}={}) {
  const date=new Date(reviewedAt),now=new Date();
  const errors=[];
  if(Number.isNaN(date.getTime())||date.getTime()>now.getTime())errors.push("QRI_REVIEW_DATE_INVALID");
  if(!Number.isInteger(Number(intervalDays))||Number(intervalDays)<1||Number(intervalDays)>3650)errors.push("QRI_REVIEW_INTERVAL_INVALID");
  if(!String(conclusion||"").trim())errors.push("QRI_REVIEW_CONCLUSION_REQUIRED");
  return {valid:errors.length===0,errors,nextReviewAt:errors.length?null:calculateNextReviewDate(date,Number(intervalDays))};
}
