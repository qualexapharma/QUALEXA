/** QUALEXA DEVI — Outils structurés d’investigation, version 1.18. */
export const INVESTIGATION_METHODS = Object.freeze([
 {id:"ishikawa",label:"Ishikawa 5M / 6M",kind:"category",groups:["Matière","Matériel","Méthode","Main-d’œuvre","Milieu","Mesure"]},
 {id:"five-why",label:"5 Why — profondeur libre",kind:"why"},
 {id:"causal-tree",label:"Arbre des causes",kind:"tree"},
 {id:"qqoqccp",label:"QQOQCCP",kind:"qqoqccp"},
 {id:"timeline",label:"Chronologie",kind:"timeline"},
 {id:"brainstorming",label:"Brainstorming",kind:"free"},
 {id:"documentary-analysis",label:"Analyse documentaire / preuves",kind:"evidence"}
]);
const txt=v=>String(v??"").trim();
export function createInvestigation(methodId,{title,problem,createdBy,at=new Date().toISOString()}={}){
 const method=INVESTIGATION_METHODS.find(m=>m.id===methodId);
 if(!method)throw new Error("Méthode d’investigation inconnue.");
 if(!txt(title)||!txt(problem)||!txt(createdBy))throw new Error("Titre, problème étudié et investigateur obligatoires.");
 return {id:globalThis.crypto?.randomUUID?.()||("inv-"+Date.now()),methodId,title:txt(title),problem:txt(problem),createdBy:txt(createdBy),createdAt:at,updatedAt:at,entries:[],conclusion:"",status:"En cours"};
}
export function addInvestigationEntry(investigation,entry,{actor,at=new Date().toISOString()}={}){
 if(!investigation||!txt(actor))throw new Error("Investigation et auteur obligatoires.");
 const method=INVESTIGATION_METHODS.find(m=>m.id===investigation.methodId);
 if(!method)throw new Error("Méthode inconnue.");
 if(!txt(entry?.content))throw new Error("Le contenu de l’élément est obligatoire.");
 const item={id:globalThis.crypto?.randomUUID?.()||("entry-"+Date.now()),content:txt(entry.content),createdBy:txt(actor),createdAt:at,evidenceIds:Array.isArray(entry.evidenceIds)?[...entry.evidenceIds]:[]};
 if(method.kind==="category"){if(!method.groups.includes(entry.group))throw new Error("Catégorie Ishikawa invalide.");item.group=entry.group;}
 if(["why","tree"].includes(method.kind)){item.parentId=entry.parentId||null;if(item.parentId&&!investigation.entries.some(x=>x.id===item.parentId))throw new Error("Élément parent introuvable.");}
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