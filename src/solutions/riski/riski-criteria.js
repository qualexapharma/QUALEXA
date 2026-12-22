/**
 * Vérifie la cohérence d'une configuration organisationnelle des niveaux NPR.
 * Aucun seuil métier n'est fourni par défaut : la configuration doit être approuvée par l'organisation.
 */
export function validateRiskCriteria(criteria) {
  const errors=[];
  if(!criteria||!Array.isArray(criteria.bands)||criteria.bands.length===0)errors.push("QRI_CRITERIA_BANDS_REQUIRED");
  const bands=Array.isArray(criteria?.bands)?criteria.bands:[];
  const sorted=[...bands].sort((a,b)=>Number(a.min)-Number(b.min));
  let previousMax=0;
  for(const band of sorted){
    const min=Number(band.min),max=Number(band.max);
    if(!Number.isInteger(min)||!Number.isInteger(max)||min<1||max<min||max>125)errors.push("QRI_CRITERIA_RANGE_INVALID");
    if(previousMax>0&&min!==previousMax+1)errors.push(min<=previousMax?"QRI_CRITERIA_RANGES_OVERLAP":"QRI_CRITERIA_RANGES_NOT_CONTIGUOUS");
    if(!String(band.label||"").trim())errors.push("QRI_CRITERIA_LABEL_REQUIRED");
    previousMax=max;
  }
  if(sorted.length&&Number(sorted[0].min)!==1)errors.push("QRI_CRITERIA_RANGE_MUST_START_AT_ONE");
  if(sorted.length&&Number(sorted[sorted.length-1].max)!==125)errors.push("QRI_CRITERIA_RANGE_MUST_END_AT_125");
  return {valid:errors.length===0,errors:[...new Set(errors)]};
}

/**
 * Classe un NPR selon les seuils explicitement fournis et validés par l'organisation.
 * Retourne « non configuré » si aucun référentiel valide n'est disponible.
 */
export function classifyRiskNpr(npr,criteria) {
  const validation=validateRiskCriteria(criteria);
  if(!validation.valid)return {configured:false,label:"Non configuré",band:null};
  const value=Number(npr);
  if(!Number.isInteger(value)||value<1||value>125)throw new RangeError("QRI_NPR_OUT_OF_RANGE");
  const band=criteria.bands.find(item=>value>=Number(item.min)&&value<=Number(item.max));
  return {configured:true,label:String(band.label),band:{min:Number(band.min),max:Number(band.max),label:String(band.label)}};
}
