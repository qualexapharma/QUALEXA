/** QUALEXA DEVI — Outils structurés d’investigation, version 1.27. */
export const INVESTIGATION_METHODS = Object.freeze([
 {id:"ishikawa",label:"Ishikawa 5M / 6M",kind:"category",description:"Organise les hypothèses par familles de causes sans présumer de la cause racine.",guidance:"Matière · Matériel · Méthode · Main-d’œuvre · Milieu · Mesure",groups:["Matière","Matériel","Méthode","Main-d’œuvre","Milieu","Mesure"]},
 {id:"five-why",label:"5 Pourquoi — 5 niveaux",kind:"why",description:"Remonte d’un fait observé vers la cause racine en cinq niveaux maximum, avec des réponses vérifiables.",guidance:"Un pourquoi par niveau ; rattacher les réponses aux faits et preuves disponibles."},
 {id:"causal-tree",label:"Arbre des causes",kind:"tree",description:"Représente plusieurs enchaînements et combinaisons de facteurs ayant contribué à l’événement.",guidance:"Créer des branches distinctes et relier chaque facteur à son élément parent."},
 {id:"qqoqccp",label:"QQOQCCP",kind:"qqoqccp",description:"Structure la collecte des faits avant toute analyse causale.",guidance:"Qui · Quoi · Où · Quand · Comment · Combien · Pourquoi."},
 {id:"timeline",label:"Chronologie",kind:"timeline",description:"Reconstitue la séquence des opérations, décisions, contrôles et constats.",guidance:"Renseigner date et heure pour chaque fait ; distinguer faits établis et hypothèses."},
 {id:"brainstorming",label:"Brainstorming",kind:"free",description:"Collecte les hypothèses de l’équipe avant leur tri et leur vérification.",guidance:"Enregistrer les propositions séparément ; aucune hypothèse n’est une cause confirmée."},
 {id:"documentary-analysis",label:"Analyse documentaire / preuves",kind:"evidence",description:"Examine les enregistrements, procédures, données et pièces associées à l’événement.",guidance:"Associer chaque élément à une référence documentaire et à une conclusion vérifiable."}
]);
let fallbackIdSequence=0;
const newId=prefix=>globalThis.crypto?.randomUUID?.()||(prefix+"-"+Date.now()+"-"+(++fallbackIdSequence));
const txt=v=>String(v??"").trim();
export function createInvestigation(methodId,{title,problem,createdBy,at=new Date().toISOString()}={}){
 const method=INVESTIGATION_METHODS.find(m=>m.id===methodId);
 if(!method)throw new Error("Méthode d’investigation inconnue.");
 if(!txt(createdBy))throw new Error("Le compte initiateur de l’investigation doit être identifié.");
 return {id:newId("inv"),methodId,title:txt(title)||method.label,problem:txt(problem),createdBy:txt(createdBy),createdAt:at,updatedAt:at,entries:[],conclusion:"",status:"En cours"};
}
export function addInvestigationEntry(investigation,entry,{actor,at=new Date().toISOString()}={}){
 if(!investigation||!txt(actor))throw new Error("Investigation et auteur obligatoires.");
 const method=INVESTIGATION_METHODS.find(m=>m.id===investigation.methodId);
 if(!method)throw new Error("Méthode inconnue.");
 if(!txt(entry?.content))throw new Error("Le contenu de l’élément est obligatoire.");
 const item={id:newId("entry"),content:txt(entry.content),createdBy:txt(actor),createdAt:at,evidenceIds:Array.isArray(entry.evidenceIds)?[...entry.evidenceIds]:[]};
 if(method.kind==="category"){if(!method.groups.includes(entry.group))throw new Error("Catégorie Ishikawa invalide.");item.group=entry.group;item.parentId=entry.parentId||null;if(item.parentId&&!investigation.entries.some(x=>x.id===item.parentId&&x.group===item.group))throw new Error("La cause parente doit appartenir à la même famille Ishikawa.");}
 if(["why","tree"].includes(method.kind)){item.parentId=entry.parentId||null;if(item.parentId&&!investigation.entries.some(x=>x.id===item.parentId))throw new Error("Élément parent introuvable.");}
 if(method.kind==="why"){
  const depthOf=(id,seen=new Set())=>{if(seen.has(id))throw new Error("Cycle détecté dans l’arbre des pourquoi.");seen.add(id);const parent=investigation.entries.find(x=>x.id===id);return parent?.parentId?1+depthOf(parent.parentId,seen):1;};
  item.depth=item.parentId?depthOf(item.parentId)+1:1;
  if(item.depth>5)throw new Error("La méthode des 5 Pourquoi est limitée à cinq niveaux de réponse.");
 }
 if(method.kind==="timeline"){if(!entry.date||!Number.isFinite(Date.parse(entry.date)))throw new Error("Date / heure invalide.");item.date=entry.date;}
 if(method.kind==="qqoqccp"){if(!["Qui","Quoi","Où","Quand","Comment","Combien","Pourquoi"].includes(entry.dimension))throw new Error("Dimension QQOQCCP invalide.");item.dimension=entry.dimension;}
 const updated=structuredClone(investigation);updated.entries.push(item);updated.updatedAt=at;return updated;
}
export function updateInvestigation(investigation,{conclusion,status,actor,at=new Date().toISOString()}={}){
 if(!txt(actor))throw new Error("Investigateur obligatoire.");
 if(status&&!["En cours","Analyse terminée"].includes(status))throw new Error("Statut invalide.");
 if(status==="Analyse terminée"&&!txt(conclusion))throw new Error("Une conclusion est obligatoire pour terminer l’analyse.");
 const updated=structuredClone(investigation);if(conclusion!==undefined)updated.conclusion=txt(conclusion);if(status)updated.status=status;updated.updatedAt=at;updated.updatedBy=txt(actor);return updated;
}
