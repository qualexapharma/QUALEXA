export const MATRIX_SCALE=Object.freeze([1,2,3,4,5]);
  // buildSeverityOccurrenceMatrix: explique le rôle de cette fonction et les données qu'elle traite.
export function buildSeverityOccurrenceMatrix(risks=[]){
  // cells: explique le rôle de cette fonction et les données qu'elle traite.
 const cells=MATRIX_SCALE.map(severity=>MATRIX_SCALE.map(occurrence=>{
  // items: explique le rôle de cette fonction et les données qu'elle traite.
  const items=(Array.isArray(risks)?risks:[]).filter(r=>Number(r.severity)===severity&&Number(r.occurrence)===occurrence);
  return {severity,occurrence,count:items.length,risks:items.map(r=>({id:r.id||null,failureMode:String(r.failure_mode||r.failureMode||""),detectability:Number(r.detectability)||null,initialNpr:Number(r.initial_npr??r.initialNpr)||0,residualNpr:r.residual_npr??r.residualNpr??null}))};
 }));
 return {rows:MATRIX_SCALE.slice().reverse().map(severity=>cells.find(row=>row[0].severity===severity)),severityScale:MATRIX_SCALE,occurrenceScale:MATRIX_SCALE};
}
