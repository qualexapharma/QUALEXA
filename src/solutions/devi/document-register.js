/** QUALEXA DEVI 1.24 — Registre documentaire et révisions. Ce module gère des métadonnées, pas le contenu binaire des fichiers. */
export const DOCUMENT_LINK_TYPES=Object.freeze(["Déviation","Événement","Investigation","Cause","Action","Confinement","Évaluation"]);
export const DOCUMENT_STATUSES=Object.freeze(["Brouillon","En vigueur","Remplacé","Archivé"]);
const clean=v=>String(v??"").trim();
export function registerDocument(dossier,input,{at=new Date().toISOString()}={}){
 const{name,fileName,mimeType,size,reference="",linkType="Déviation",linkId,uploadedBy,classification="Interne",retentionRule="",checksum=null}=input||{};
 if(!clean(name)||!clean(fileName)||!clean(mimeType)||!Number.isFinite(Number(size))||Number(size)<0||!DOCUMENT_LINK_TYPES.includes(linkType)||!clean(linkId)||!clean(uploadedBy))throw new Error("Métadonnées, lien métier et déposant obligatoires.");
 const d=structuredClone(dossier);d.documents??=[];const previous=d.documents.filter(x=>x.reference&&x.reference===clean(reference)),revision=previous.length?Math.max(...previous.map(x=>x.revision))+1:1;
 const doc={id:"doc-"+Date.now()+"-"+(d.documents.length+1),reference:clean(reference)||"DOC-"+String(d.documents.length+1).padStart(4,"0"),name:clean(name),fileName:clean(fileName),mimeType:clean(mimeType),size:Number(size),linkType,linkId,uploadedBy:clean(uploadedBy),uploadedAt:at,classification:clean(classification),retentionRule:clean(retentionRule),checksum:checksum||null,revision,status:"En vigueur",supersedes:previous.at(-1)?.id||null,history:[{at,actor:clean(uploadedBy),action:"DOCUMENT_REGISTERED"}]};
 if(previous.length)previous.at(-1).status="Remplacé";d.documents.push(doc);d.history??=[];d.history.push({at,action:"DOCUMENT_REGISTERED",actor:clean(uploadedBy),details:doc.reference+" v"+revision});return d;
}
export function updateDocumentStatus(dossier,id,{status,actor,reason,at=new Date().toISOString()}={}){
 if(!DOCUMENT_STATUSES.includes(status)||!clean(actor)||!clean(reason))throw new Error("Statut, acteur et justification obligatoires.");
 const d=structuredClone(dossier),doc=d.documents?.find(x=>x.id===id);if(!doc)throw new Error("Document introuvable.");if(doc.status==="Archivé")throw new Error("Document archivé non modifiable.");if(status==="Brouillon"&&doc.status!=="Brouillon")throw new Error("Retour au brouillon interdit.");
 doc.status=status;doc.history.push({at,actor:clean(actor),action:"DOCUMENT_STATUS_CHANGED",details:status+" — "+clean(reason)});d.history??=[];d.history.push({at,action:"DOCUMENT_STATUS_CHANGED",actor:clean(actor),details:doc.reference+" — "+status});return d;
}
export function listDocuments(dossier,{linkType,linkId,status}={}){return(dossier?.documents||[]).filter(d=>(!linkType||d.linkType===linkType)&&(!linkId||d.linkId===linkId)&&(!status||d.status===status))}
