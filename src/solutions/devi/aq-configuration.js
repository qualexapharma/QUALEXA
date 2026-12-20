/** Configuration AQ G×O×D : nombre de niveaux et libellés configurables. */
const copy = value => structuredClone(value);
export function validateRiskConfiguration(grid) {
  const errors = [];
  if (!grid?.scales || !Array.isArray(grid.thresholds)) return ["Grille incomplète."];
  for (const key of ["G","O","D"]) {
    const scale = grid.scales[key];
    if (!Array.isArray(scale) || scale.length < 2 || scale.length > 10) {
      errors.push(key + " : deux à dix niveaux sont requis.");
      continue;
    }
    const values = scale.map(item => Number(item.value)).sort((a,b)=>a-b);
    if (values.some((value,index)=>value !== index + 1) || scale.some(item => !String(item.label || "").trim() || !String(item.criterion || "").trim())) {
      errors.push(key + " : cotations continues à partir de 1, libellés et critères justificatifs intégrés obligatoires.");
    }
  }
  const maxNpr = ["G","O","D"].reduce((product,key)=>product * Math.max(0,...(grid.scales[key]||[]).map(item=>Number(item.value)||0)),1);
  const thresholds = [...grid.thresholds].sort((a,b)=>a.min-b.min);
  if (thresholds.length !== 3) errors.push("Trois seuils NPR sont requis.");
  let next = 1;
  for (const threshold of thresholds) {
    if (!Number.isInteger(Number(threshold.min)) || !Number.isInteger(Number(threshold.max)) ||
        Number(threshold.min) !== next || Number(threshold.max) < Number(threshold.min) ||
        !String(threshold.severity || "").trim()) {
      errors.push("Les seuils NPR doivent être continus, sans chevauchement, avec une classe renseignée.");
      break;
    }
    next = Number(threshold.max) + 1;
  }
  if (next !== maxNpr + 1) errors.push("Les seuils doivent couvrir le NPR de 1 à " + maxNpr + ".");
  return errors;
}
export function createRiskConfiguration(config,{version,author,reason,at=new Date().toISOString()}={}) {
  const errors=validateRiskConfiguration(config);
  if(errors.length) throw new Error(errors.join(" "));
  if(!String(version||"").trim()||!String(author||"").trim()||!String(reason||"").trim()) throw new Error("Version, auteur AQ et motif obligatoires.");
  return {version,author,reason,createdAt:at,status:"Brouillon",snapshot:copy(config),approval:null};
}
export function approveRiskConfiguration(record,{approver,comment,at=new Date().toISOString()}={}) {
  if(record.status!=="Brouillon") throw new Error("Seule une version brouillon peut être approuvée.");
  if(!approver?.trim()||!comment?.trim()) throw new Error("Approbateur et commentaire obligatoires.");
  if(approver===record.author) throw new Error("L'auteur ne peut pas approuver sa propre configuration.");
  return {...copy(record),status:"Approuvée",approval:{approver,comment,at}};
}
export function activateRiskConfiguration(record,{activatedBy,reason,activeVersion=null,at=new Date().toISOString()}={}) {
  if(record.status!=="Approuvée") throw new Error("Une version approuvée est requise.");
  if(!activatedBy?.trim()||!reason?.trim()) throw new Error("Responsable et motif d'activation obligatoires.");
  return {...copy(record),status:"Active",activation:{activatedBy,reason,at},supersedes:activeVersion};
}
