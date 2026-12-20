export const DEFAULT_GOD = {
 version:1,
 scales:{
  G:[{"value":1,"label":"Négligeable","criterion":"Aucune conséquence significative identifiée pour le patient, la qualité du produit ou la conformité."},{"value":2,"label":"Mineure","criterion":"Conséquence limitée, sans impact attendu sur le patient et maîtrisable par les contrôles habituels."},{"value":3,"label":"Modérée","criterion":"Impact potentiel modéré sur la qualité du produit ou le procédé, nécessitant une évaluation documentée."},{"value":4,"label":"Majeure","criterion":"Impact important possible sur la qualité du produit, le patient ou la conformité BPF/réglementaire."},{"value":5,"label":"Catastrophique","criterion":"Conséquence critique potentielle pour le patient, la qualité du produit ou la conformité réglementaire."}],
  O:[{"value":1,"label":"Très rare","criterion":"Première occurrence connue, sans antécédent identifié."},{"value":2,"label":"Rare","criterion":"Événement exceptionnel ou très rarement observé."},{"value":3,"label":"Occasionnelle","criterion":"Événement déjà observé de manière occasionnelle."},{"value":4,"label":"Fréquente","criterion":"Récurrence documentée de l’événement."},{"value":5,"label":"Très fréquente","criterion":"Récurrence répétée ou tendance défavorable identifiée."}],
  D:[{"value":1,"label":"Détection quasi certaine","criterion":"Détection automatique et immédiate avant toute conséquence."},{"value":2,"label":"Détection élevée","criterion":"Détection très probable par un contrôle systématique avant l’étape suivante."},{"value":3,"label":"Détection moyenne","criterion":"Détection probable par les contrôles périodiques prévus."},{"value":4,"label":"Détection faible","criterion":"Détection incertaine, dépendant d’un contrôle non systématique ou aléatoire."},{"value":5,"label":"Très difficile à détecter","criterion":"Absence de contrôle détectif adapté ou anomalie très difficile à détecter."}]
 },
 thresholds:[{min:1,max:20,severity:"Mineure"},{min:21,max:50,severity:"Majeure"},{min:51,max:125,severity:"Critique"}]
};
export const INVESTIGATION_TOOLS=[
 {id:"ishikawa",label:"Ishikawa 5M / 6M"},{id:"five-why",label:"5 Why"},{id:"causal-tree",label:"Arbre des causes"},{id:"qqoqccp",label:"QQOQCCP"},{id:"timeline",label:"Analyse chronologique"}
];
export function calculateRisk(c,grid=DEFAULT_GOD){
 const vals=[c.G,c.O,c.D].map(Number);
 if(vals.some((v,i)=>!Number.isInteger(v)||!grid.scales[["G","O","D"][i]]?.some(level=>Number(level.value)===v)))throw new Error("Cotations G, O et D invalides.");
 const npr=vals[0]*vals[1]*vals[2],rule=grid.thresholds.find(t=>npr>=t.min&&npr<=t.max);
 return {G:vals[0],O:vals[1],D:vals[2],npr,severity:rule?.severity??"À classifier"};
}
export function validateDeviation(d){
 const errors=[];
 if(!d.description?.trim())errors.push("Description obligatoire.");
 if(!d.observedAt)errors.push("Date d'observation obligatoire.");
 if(!d.companyId||!d.structureId)errors.push("Entreprise et structure obligatoires.");
 if(d.risk&&!d.riskValidated)errors.push("Validation AQ du risque requise.");
 if(["Majeure","Critique"].includes(d.risk?.severity)&&!d.investigations?.length)errors.push("Une méthode d'investigation est obligatoire.");
 return errors;
}
export function nextNumber(prefix,items){
 const year=new Date().getFullYear(),n=items.filter(x=>x.number?.startsWith(prefix+"-"+year+"-")).length+1;
 return prefix+"-"+year+"-"+String(n).padStart(4,"0");
}


/**
 * Validate the minimum information required to submit an event declaration.
 * This is a local prototype rule set, not a validated GMP workflow.
 */
export function validateEventDeclaration(input,{now=Date.now()}={}){
 const errors=[];
 if(!input?.observedAt)errors.push("La date et l’heure d’observation sont obligatoires.");
 else{
  const observed=Date.parse(input.observedAt);
  if(!Number.isFinite(observed))errors.push("La date d’observation est invalide.");
  else if(observed>now)errors.push("La date d’observation ne peut pas être dans le futur.");
 }
 if(!String(input?.companyId??"").trim())errors.push("L’entreprise est obligatoire.");
 if(!String(input?.structureId??"").trim())errors.push("Le site / la structure est obligatoire.");
 if(String(input?.description??"").trim().length<10)errors.push("La description doit contenir au moins 10 caractères.");
 if(!["incident","deviation"].includes(input?.orientation))errors.push("L’orientation initiale est invalide.");
 return errors;
}
