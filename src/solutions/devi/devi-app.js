import {DEFAULT_GOD,INVESTIGATION_TOOLS,calculateRisk,nextNumber,validateEventDeclaration} from "./devi-domain.js";
import {createDeviationDossier} from "./deviation-workflow.js";
import {assessRisk, approveRiskAssessment} from "./risk-assessment.js";
import {IMPACT_DOMAINS, IMPACT_STATUSES, assessImpact, approveImpactAssessment} from "./impact-assessment.js";
import {CONTAINMENT_TYPES, addContainmentMeasure, updateContainmentMeasure, verifyContainmentMeasure} from "./containment.js";
import {INVESTIGATION_METHODS, createInvestigation, addInvestigationEntry, updateInvestigation} from "./investigation-tools.js";
import {CAUSE_STATUSES, CAUSE_TYPES, addCause, linkCauseEvidence, updateCauseStatus, validateRcaConclusion} from "./causes.js";
import {createAction, updateAction} from "./actions.js";
import {validateRiskConfiguration} from "./aq-configuration.js";
import {EFFECTIVENESS_METHODS, createEffectivenessCheck, concludeEffectivenessCheck} from "./effectiveness.js";
const KEY="qualexa.devi.local.v1";
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const blank=()=>({events:[],incidents:[],deviations:[],grid:structuredClone(DEFAULT_GOD),audit:[]});
let db;try{db=JSON.parse(localStorage.getItem(KEY))||blank()}catch{db=blank()}
const save=(action,detail)=>{db.audit.push({at:new Date().toISOString(),action,detail});localStorage.setItem(KEY,JSON.stringify(db))};
const now=()=>new Date().toISOString().slice(0,16);
const badge=s=>'<span class="dv-badge '+(s==="Critique"?"critical":s==="Majeure"?"major":s==="Mineure"?"minor":"neutral")+'">'+esc(s)+'</span>';
const table=(heads,rows)=>rows.length?'<div class="dv-table-wrap"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>':'<div class="dv-empty">Aucun enregistrement.</div>';
const card=(title,content)=>'<section class="dv-card"><h2>'+title+'</h2>'+content+'</section>';
// Centralise la création des dossiers afin que toutes les voies de qualification
// produisent la même structure métier et conservent le lien avec l’événement source.
function makeDev(e){
 return createDeviationDossier(e,{
  id:crypto.randomUUID(),
  number:nextNumber("DEV",db.deviations),
  createdAt:new Date().toISOString(),
  origin:e.orientation==="incident"?"Requalification AQ d'un incident":"Déclaration directe"
 });
}
function render(root,page){
 const host=$("#dv-content",root);if(!host)return;
 const open=db.deviations.filter(d=>!["Clôturée","Annulée"].includes(d.status));
 const pending=db.incidents.filter(i=>i.status==="En attente AQ");
 const stats='<div class="dv-stats"><article><span>Événements</span><b>'+db.events.length+'</b><small>Déclarations reçues</small></article><article><span>Incidents en attente AQ</span><b>'+pending.length+'</b><small>Qualification obligatoire</small></article><article><span>Déviations ouvertes</span><b>'+open.length+'</b><small>Dossiers en cours</small></article><article><span>Actions non vérifiées</span><b>'+db.deviations.reduce((n,d)=>n+d.actions.filter(a=>a.status!=="Vérifiée").length,0)+'</b><small>Suivi des actions</small></article></div>';
 const events=[...db.events].reverse().map(e=>'<tr><td><b>'+esc(e.number)+'</b></td><td>'+esc(e.observedAt.replace("T"," "))+'</td><td>'+esc(e.companyId)+' / '+esc(e.structureId)+'</td><td>'+esc(e.description)+'</td><td>'+esc(e.orientation)+'</td><td>'+esc(e.status)+'</td><td><button class="dv-btn dv-btn-small" data-view-event="'+e.id+'">Voir</button></td></tr>');
 const incidents=[...db.incidents].reverse().map(i=>'<tr><td><b>'+esc(i.number)+'</b></td><td>'+esc(i.eventNumber)+'</td><td>'+esc(i.description)+'</td><td>'+esc(i.status)+'</td><td>'+(["En attente AQ","Complément reçu — en attente AQ"].includes(i.status)?'<button class="dv-btn dv-btn-primary dv-btn-small" data-aq="dev" data-id="'+i.id+'">Confirmer / qualifier déviation</button> <button class="dv-btn dv-btn-small" data-aq="info" data-id="'+i.id+'">Demander un complément</button> <button class="dv-btn dv-btn-small" data-aq="no" data-id="'+i.id+'">Conclure non-déviation</button>':["Complément demandé au déclarant","Demande envoyée au déclarant"].includes(i.status)?'<button class="dv-btn dv-btn-primary dv-btn-small" data-incident-complete="'+i.id+'">Compléter le dossier</button>':i.status==="Clôture proposée — approbation requise"?'<button class="dv-btn dv-btn-primary dv-btn-small" data-incident-close="'+i.id+'">Approuver la clôture</button>':'—')+'</td></tr>');
 const devRows=[...db.deviations].reverse().map(d=>'<tr><td><b>'+esc(d.number)+'</b></td><td>'+esc(d.createdAt.slice(0,10))+'</td><td>'+esc(d.description)+'</td><td>'+(d.risk?d.risk.npr:"À évaluer")+'</td><td>'+badge(d.risk?.severity)+'</td><td>'+esc(d.status)+'</td><td><button class="dv-btn dv-btn-small" data-open="'+d.id+'">Ouvrir</button> <button class="dv-btn dv-btn-small" data-plan="'+d.id+'">Plan d’action</button></td></tr>');
 if(page==="dashboard")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">TABLEAU DE BORD</span><h2>Pilotage des événements qualité</h2><p>Déclarations, qualification AQ et suivi des déviations.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Nouvelle déclaration</button></div>'+stats+card("Derniers événements",table(["Référence","Observation","Entreprise / structure","Description","Orientation","Statut",""],events.slice(0,6)))+card("Déviations récentes",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows.slice(0,6)));
 if(page==="declare")declaration(host,root);
 if(page==="events")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">REGISTRE</span><h2>Événements déclarés</h2><p>Déclaration simple, qualification différée si nécessaire.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Déclarer</button></div>'+card("Registre des événements",table(["Référence","Observation","Entreprise / structure","Description","Orientation","Statut",""],events));
 if(page==="incidents")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">QUALIFICATION AQ</span><h2>Incidents à évaluer</h2><p>Tout incident non initié directement comme déviation passe par l’évaluation AQ.</p></div></div>'+card("File AQ",table(["Référence","Événement source","Description","Statut","Décision AQ"],incidents));
 if(page==="deviations")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DOSSIERS QUALITÉ</span><h2>Registre des déviations</h2></div></div>'+card("Déviations",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows));
 if(page==="investigations")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">CAUSES RACINES</span><h2>Outils d’investigation</h2><p>AMDEC est séparée : elle sert à l’évaluation des risques.</p></div></div>'+card("Méthodes disponibles",'<div class="dv-method-grid">'+INVESTIGATION_TOOLS.map(t=>'<article><b>'+t.label+'</b><p>Outil d’analyse structuré à renseigner dans le dossier de déviation.</p><span class="dv-tag">Investigation</span></article>').join("")+'</div>')+card("Déviations majeures et critiques",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows.filter((r,i)=>["Majeure","Critique"].includes([...db.deviations].reverse()[i]?.risk?.severity))));
 if(page==="actions"){const acts=db.deviations.flatMap(d=>(d.actions||[]).map(a=>'<tr><td>'+esc(d.number)+'</td><td>'+esc(a.description)+'</td><td>'+esc(a.type)+'</td><td>'+esc(a.owner)+'</td><td>'+esc(a.dueDate)+'</td><td>'+esc(a.observation||"—")+'</td><td>'+esc(a.status)+'</td></tr>'));host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PLAN D’ACTIONS</span><h2>Actions liées aux déviations</h2></div></div>'+card("Actions",table(["Déviation","Action","Type","Responsable","Échéance","Observation","Statut"],acts))}
 if(page==="my-tasks"){const context=coreContext(),tasks=window.QUALEXA_NOTIFICATIONS?.listTasks(context?.user?.id)||[];host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">ESPACE PERSONNEL</span><h2>Mes tâches attribuées</h2><p>Tâches reçues depuis les solutions QUALEXA via le service CORE partagé.</p></div></div>'+card("Tâches",table(["Solution","Objet","Description","Échéance","Statut"],tasks.map(t=>'<tr><td>'+esc(t.solution)+'</td><td>'+esc(t.title)+'</td><td>'+esc(t.description||"—")+'</td><td>'+esc(t.dueAt||"—")+'</td><td>'+esc(t.status)+'</td></tr>')))}
 if(page==="settings")settings(host,root);
 host.querySelectorAll("[data-page-go]").forEach(b=>b.onclick=()=>nav(root,b.dataset.pageGo));
 host.querySelectorAll("[data-aq]").forEach(b=>b.onclick=()=>aqDecision(b.dataset.id,b.dataset.aq,root));
 host.querySelectorAll("[data-incident-complete]").forEach(b=>b.onclick=()=>completeIncidentRequest(b.dataset.incidentComplete,root));
 host.querySelectorAll("[data-incident-close]").forEach(b=>b.onclick=()=>approveIncidentClosure(b.dataset.incidentClose,root));
 host.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>detail(b.dataset.open,root));
 host.querySelectorAll("[data-plan]").forEach(b=>b.onclick=()=>actionPlan(b.dataset.plan,root));
 host.querySelectorAll("[data-view-event]").forEach(b=>b.onclick=()=>{const e=db.events.find(x=>x.id===b.dataset.viewEvent);alert(e.number+"\nObservation : "+e.observedAt+"\nSaisie : "+e.createdAt+"\n"+e.companyId+" / "+e.structureId+"\n"+e.description)});
}
function nav(root,p){root.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));render(root,p)}
function coreContext(){return window.QUALEXA_CORE_CONTEXT?.()||null}
function currentActor(){const u=coreContext()?.user;return u?.full_name||u?.username||"Utilisateur connecté"}
function companyUsers(){return coreContext()?.users||[]}
function userOptions(selected=""){return companyUsers().map(u=>'<option value="'+esc(u.id)+'"'+(u.id===selected?' selected':'')+'>'+esc(u.full_name||u.username)+' · '+esc(u.username)+'</option>').join("")}
function declaration(host,root){
 const draftKey="qualexa.devi.event-draft.v2";
 const draft=(()=>{try{return JSON.parse(localStorage.getItem(draftKey)||"{}")}catch{return {}}})();
 const context=coreContext(),user=context?.user||{},company=context?.company||{},structure=context?.structure||{};
 const companyId=user.company_id||"",structureId=user.structure_id||"";
 const categories=["Process","Produit","Documentation","Environnement","Systèmes informatiques","Équipements"];
 const sources=["Observation directe","Contrôle en cours de processus","Contrôle qualité","Audit / inspection","Réclamation","E-Logbook","Autre"];
 const val=(name,fallback="")=>esc(draft[name]??fallback);
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DÉCLARATION RAPIDE</span><h2>Déclarer un événement qualité</h2><p>Choisis d’abord le type de déclaration. Les informations d’identité et d’organisation proviennent de QUALEXA CORE.</p></div></div>'+
 '<form id="dv-form" class="dv-card dv-form" novalidate>'+
 '<div class="dv-section-heading"><span>01</span><div><b>Nature de l’événement</b><small>Incident ou déviation</small></div></div>'+
 '<div class="dv-orientation"><label><input type="radio" name="orientation" value="incident" '+(draft.orientation!=="deviation"?"checked":"")+'> <span><b>Incident</b><small>Déclaration simplifiée, puis évaluation AQ.</small></span></label>'+
 '<label><input type="radio" name="orientation" value="deviation" '+(draft.orientation==="deviation"?"checked":"")+'> <span><b>Déviation</b><small>Ouverture directe d’un dossier complet.</small></span></label></div>'+
 '<div class="dv-callout"><b>'+esc(company.name||"Entreprise non définie dans CORE")+'</b> · '+esc(structure.name||"Structure non définie dans CORE")+'<br><small>Déclarant : '+esc(user.full_name||user.username||"Session non identifiée")+'</small></div>'+
 '<input type="hidden" name="companyId" value="'+esc(companyId)+'"><input type="hidden" name="structureId" value="'+esc(structureId)+'"><input type="hidden" name="reporter" value="'+esc(user.full_name||user.username||"")+'">'+
 '<div class="dv-section-heading"><span>02</span><div><b>Identification</b><small>Contexte de l’événement</small></div></div>'+
 '<div class="dv-form-grid"><label>Date et heure d’observation *<input name="observedAt" type="datetime-local" value="'+val("observedAt",now())+'" required></label>'+
 '<label>Source de l’événement<select name="source">'+sources.map(x=>'<option'+(draft.source===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Catégorie<select name="type">'+categories.map(x=>'<option'+(draft.type===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label></div>'+
 '<div class="dv-section-heading"><span>03</span><div><b>Description factuelle</b><small>Décrire les faits constatés, sans supposer la cause</small></div></div>'+
 '<label class="dv-block-label">Description de l’événement *<textarea name="description" rows="5" minlength="10" required placeholder="Que s’est-il passé ? Où ? Dans quelle activité ?">'+val("description")+'</textarea></label>'+
 '<div class="dv-form-grid"><label class="dv-span-2">Élément concerné<input name="affectedElement" value="'+val("affectedElement")+'" placeholder="Produit, lot, équipement, document, opération…"></label></div>'+
 '<div class="dv-deviation-only" id="dv-deviation-fields">'+
 '<div class="dv-section-heading"><span>04</span><div><b>Informations complémentaires de la déviation</b><small>À renseigner lors d’une déclaration directe de déviation</small></div></div>'+
 '<div class="dv-form-grid"><label>Classification initiale<select name="initialClassification">'+["À déterminer","Mineure","Majeure","Critique"].map(x=>'<option'+((draft.initialClassification||"À déterminer")===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Référence documentaire<input name="documentReference" value="'+val("documentReference")+'"></label></div></div>'+
 '<div class="dv-section-heading"><span>05</span><div><b>Pièces justificatives</b><small>Photos et documents disponibles</small></div></div>'+
 '<label class="dv-block-label">Ajouter des fichiers<input name="files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"></label>'+
 '<div id="dv-file-list" class="dv-file-list"><span class="dv-muted">Aucun fichier sélectionné.</span></div>'+
 '<p class="dv-muted">Prototype local : seuls les noms, formats et tailles des fichiers sont conservés ; le contenu n’est pas encore stocké.</p>'+
 '<div class="dv-form-actions"><button type="button" class="dv-btn dv-btn-secondary" id="dv-save-draft">Enregistrer le brouillon</button><button type="submit" class="dv-btn dv-btn-primary">Soumettre la déclaration</button><span id="dv-draft-status" class="dv-muted" role="status">Brouillon local disponible</span></div>'+
 '<div id="dv-form-error" class="dv-form-error" role="alert" aria-live="polite"></div></form>';
 const form=$("#dv-form",host),fileInput=form.elements.files,fileList=$("#dv-file-list",host),deviationFields=$("#dv-deviation-fields",host);
 const toggleOrientation=()=>{const orientation=form.elements.orientation.value;deviationFields.hidden=orientation!=="deviation";form.elements.initialClassification.disabled=orientation!=="deviation";form.elements.documentReference.disabled=orientation!=="deviation"};
 const values=()=>Object.fromEntries([...new FormData(form).entries()].filter(([k])=>k!=="files"));
 const persistDraft=()=>{const data=values();localStorage.setItem(draftKey,JSON.stringify({...data,savedAt:new Date().toISOString()}));$("#dv-draft-status",host).textContent="Brouillon enregistré · "+new Date().toLocaleTimeString()};
 const updateFiles=()=>{const files=[...fileInput.files];fileList.innerHTML=files.length?files.map(f=>'<span class="dv-file-chip">'+esc(f.name)+' · '+Math.ceil(f.size/1024)+' Ko</span>').join(""):'<span class="dv-muted">Aucun fichier sélectionné.</span>'};
 form.addEventListener("input",persistDraft);form.addEventListener("change",()=>{toggleOrientation();persistDraft();updateFiles()});
 $("#dv-save-draft",host).onclick=()=>{persistDraft();alert("Brouillon enregistré dans ce navigateur.")};
 fileInput.addEventListener("change",updateFiles);updateFiles();toggleOrientation();
 form.onsubmit=ev=>{
  ev.preventDefault();ev.stopPropagation();
  const data=values(),errors=validateEventDeclaration(data);
  if(!context?.user)errors.push("Session CORE introuvable : reconnecte-toi avant de déclarer un événement.");
  if(!companyId||!structureId)errors.push("L’entreprise et la structure doivent être renseignées dans ton profil CORE.");
  if(errors.length){$("#dv-form-error",host).textContent=errors.join(" ");return}
  const createdAt=new Date().toISOString(),orientation=data.orientation;
  const e={id:crypto.randomUUID(),number:nextNumber("EVT",db.events),createdAt,observedAt:data.observedAt,observedDate:data.observedAt.slice(0,10),observedTime:data.observedAt.slice(11,16),companyId,companyName:company.name||"",structureId,structureName:structure.name||"",reporter:user.full_name||user.username||"",reporterId:user.id||"",source:data.source,type:data.type,description:data.description.trim(),affectedElement:String(data.affectedElement||"").trim(),initialClassification:orientation==="deviation"?data.initialClassification:"",documentReference:orientation==="deviation"?String(data.documentReference||"").trim():"",orientation,attachments:[...fileInput.files].map(f=>({name:f.name,size:f.size,type:f.type,lastModified:f.lastModified})),status:"Soumis"};
  db.events.push(e);
  if(orientation==="incident"){db.incidents.push({id:crypto.randomUUID(),number:nextNumber("INC",db.incidents),eventId:e.id,eventNumber:e.number,description:e.description,status:"En attente AQ",createdAt});e.status="En attente AQ"}
  else{const d=makeDev(e);d.initialClassification=e.initialClassification;db.deviations.push(d);e.deviationId=d.id;e.status="Déviation initiée"}
  save("EVENT_DECLARED",e.number);localStorage.removeItem(draftKey);alert("Déclaration enregistrée : "+e.number);nav(root,orientation==="incident"?"incidents":"deviations");
 };
}
function aqDecision(id,choice,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const e=db.events.find(x=>x.id===i.eventId);if(!e)return;
 if(choice==="info"){
  const request=prompt("Informations complémentaires demandées au déclarant :");
  if(!request?.trim())return;
  i.status="Complément demandé au déclarant";i.complementRequests??=[];
  i.complementRequests.push({request:request.trim(),requestedAt:new Date().toISOString(),requestedBy:"AQ"});
  e.status="Complément demandé";save("AQ_INCIDENT_COMPLEMENT_REQUESTED",i.number);render(root,"incidents");return;
 }
 if(choice==="no"){
  const reason=prompt("Justification AQ de la conclusion non-déviation (obligatoire) :");
  if(!reason?.trim())return;
  i.status="Clôture proposée — approbation requise";
  i.aqDecision={decision:"Non-déviation",reason:reason.trim(),at:new Date().toISOString(),by:"AQ"};
  e.status="Non-déviation — clôture à approuver";
 }else if(i.deviationId){
  const d=db.deviations.find(x=>x.id===i.deviationId);if(!d)return;
  d.status="À compléter par AQ";
  d.aqReview={decision:"Déviation confirmée",at:new Date().toISOString(),by:"AQ"};
  i.status="Déviation confirmée — dossier en cours";
  i.aqDecision={decision:"Déviation confirmée",at:new Date().toISOString(),by:"AQ"};
  e.status="Déviation confirmée";
 }else{
  const d=makeDev(e);d.status="À compléter par le déclarant";d.reporter=e.reporter||"Déclarant de l’événement";d.reporterId=e.reporterId||null;d.initialClassification=e.initialClassification||"À déterminer";d.affectedElement=e.affectedElement||"";
  d.requestedCompletion={requestedAt:new Date().toISOString(),requestedBy:"AQ",status:"En attente"};
  d.completion={description:e.description,product:e.product||"",dci:e.dci||"",lots:e.lots||"",equipment:e.equipment||"",location:e.location||"",operation:e.operation||"",material:e.material||"",documentReference:e.documentReference||""};
  db.deviations.push(d);i.deviationId=d.id;i.status="Demande envoyée au déclarant";
  i.aqDecision={decision:"Déviation",at:new Date().toISOString(),by:"AQ"};
  e.deviationId=d.id;e.status="Requalifié en déviation — complétion demandée";
 }
 save("AQ_INCIDENT_DECISION",i.number);render(root,"incidents");
}
function completeIncidentRequest(id,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const d=db.deviations.find(x=>x.id===i.deviationId),e=db.events.find(x=>x.id===i.eventId);
 if(!e)return;
 const current=d?.completion||{description:e.description,product:e.product||"",dci:e.dci||"",lots:e.lots||"",equipment:e.equipment||"",location:e.location||"",operation:e.operation||"",material:e.material||"",documentReference:e.documentReference||""};
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" aria-label="Fermer">×</button><span class="dv-kicker">COMPLÉMENT DU DÉCLARANT</span><h2>'+esc(i.number)+'</h2><p class="dv-muted">Événement source : '+esc(i.eventNumber)+' · Les informations initiales sont conservées et préremplies.</p><form id="dv-completion-form" class="dv-form"><label class="dv-block-label">Description détaillée *<textarea name="description" rows="5" required minlength="10">'+esc(current.description||"")+'</textarea></label><div class="dv-form-grid"><label>Produit<input name="product" value="'+esc(current.product)+'"></label><label>DCI<input name="dci" value="'+esc(current.dci)+'"></label><label>Lot(s)<input name="lots" value="'+esc(current.lots)+'"></label><label>Équipement<input name="equipment" value="'+esc(current.equipment)+'"></label><label>Lieu / ligne<input name="location" value="'+esc(current.location)+'"></label><label>Opération<input name="operation" value="'+esc(current.operation)+'"></label><label>Matière / article<input name="material" value="'+esc(current.material)+'"></label><label>Référence documentaire<input name="documentReference" value="'+esc(current.documentReference)+'"></label></div><label class="dv-block-label">Réponse aux demandes AQ<textarea name="response" rows="3"></textarea></label><div class="dv-form-actions"><button type="submit" class="dv-btn dv-btn-primary">Transmettre à AQ</button></div></form></div>';
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 $("#dv-completion-form",dialog).onsubmit=ev=>{
  ev.preventDefault();const fd=new FormData(ev.currentTarget),description=String(fd.get("description")||"").trim();
  if(description.length<10){alert("La description doit contenir au moins 10 caractères.");return}
  const completion={description,product:String(fd.get("product")||"").trim(),dci:String(fd.get("dci")||"").trim(),lots:String(fd.get("lots")||"").trim(),equipment:String(fd.get("equipment")||"").trim(),location:String(fd.get("location")||"").trim(),operation:String(fd.get("operation")||"").trim(),material:String(fd.get("material")||"").trim(),documentReference:String(fd.get("documentReference")||"").trim(),response:String(fd.get("response")||"").trim(),submittedAt:new Date().toISOString(),submittedBy:e.reporter||"Déclarant"};
  if(d){d.completion=completion;d.status="Complétée par le déclarant — en attente AQ";i.status="Complément reçu — en attente AQ"}
  else{i.reporterResponse=completion;i.status="Complément reçu — en attente AQ"}
  e.status="Complément transmis à AQ";save("INCIDENT_REPORTER_COMPLEMENT_SUBMITTED",i.number);dialog.close();render(root,"incidents");
 };
}
function approveIncidentClosure(id,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const reason=prompt("Commentaire de l’approbateur AQ pour autoriser la clôture :");if(!reason?.trim())return;
 i.status="Clôturé — non-déviation";i.closureApproval={approvedAt:new Date().toISOString(),approvedBy:"Approbateur AQ",comment:reason.trim()};
 const e=db.events.find(x=>x.id===i.eventId);if(e)e.status="Clôturé — non-déviation";
 save("INCIDENT_CLOSURE_APPROVED",i.number);render(root,"incidents");
}
function detail(id,root){
 const d=db.deviations.find(x=>x.id===id);if(!d)return;
 const opts=k=>db.grid.scales[k].map(x=>'<option value="'+x.value+'">'+x.value+' — '+esc(x.label)+'</option>').join("");
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 // L'évaluation et l’approbation AQ sont deux opérations séparées :
 // l’auteur de la cotation documente G/O/D, puis une validation distincte est requise.
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" aria-label="Fermer">×</button><div class="dv-detail"><span class="dv-kicker">DOSSIER DE DÉVIATION</span><h2>'+esc(d.number)+'</h2><p>'+esc(d.description)+'</p><h3>Évaluation G × O × D</h3><p class="dv-muted">G : gravité · O : occurrence · D : difficulté de détection. Une valeur D élevée signifie que l’anomalie est plus difficile à détecter.</p><div class="dv-detail-grid"><label>Gravité G<select id="dv-g">'+opts("G")+'</select></label><label>Occurrence O<select id="dv-o">'+opts("O")+'</select></label><label>Détectabilité D<select id="dv-d">'+opts("D")+'</select></label></div><div class="dv-form-grid"><label>Justification G *<select id="dv-rg"><option value="">Sélectionner…</option><option>Impact potentiel sur le patient</option><option>Impact sur la qualité du produit</option><option>Impact réglementaire ou BPF</option><option>Impact sur la continuité du procédé</option><option>Autre justification documentée</option></select></label><label>Justification O *<select id="dv-ro"><option value="">Sélectionner…</option><option>Première occurrence connue</option><option>Événement rare</option><option>Événement déjà observé</option><option>Récurrence documentée</option><option>Tendance défavorable identifiée</option><option>Autre justification documentée</option></select></label><label>Justification D *<select id="dv-rd"><option value="">Sélectionner…</option><option>Détection automatique et immédiate</option><option>Contrôle systématique avant étape suivante</option><option>Contrôle périodique</option><option>Détection aléatoire</option><option>Absence de contrôle détectif adapté</option><option>Autre justification documentée</option></select></label><input type="hidden" id="dv-risk-author"></div><div id="dv-result" class="dv-risk-result">Cotation à calculer</div><button class="dv-btn dv-btn-primary" id="dv-risk-save">Enregistrer l’évaluation du risque</button><div id="dv-risk-approval" class="dv-callout"></div><hr><h3>Actions immédiates</h3><p class="dv-muted">Actions prises sans délai pour maîtriser la situation. Plusieurs actions peuvent être enregistrées séparément.</p><div class="dv-callout"><b>Actions immédiates enregistrées : '+(d.containment?.length||0)+'</b><br>'+((d.containment||[]).map(m=>esc(m.type)+" — "+esc(m.status)+" · "+esc(m.owner)+" · échéance "+esc(m.dueDate)).join("<br>")||"Aucune action immédiate.")+'</div><form id="dv-containment-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type">'+CONTAINMENT_TYPES.map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>Responsable<select name="ownerId" required><option value="">Sélectionner un utilisateur de l’entreprise</option>'+userOptions()+'</select></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description de l’action (facultative)<input name="description" placeholder="Précision utile sur l’action immédiate"></label></div><button class="dv-btn dv-btn-primary">Ajouter l’action immédiate</button></form><div id="dv-containment-list"></div><hr><h3>Évaluation d’impact</h3><p class="dv-muted">Chaque domaine doit être qualifié. « À déterminer » reste distinct de « Aucun impact ». Toute décision de disposition de lot doit être justifiée et approuvée selon les habilitations applicables ; cette interface ne libère aucun lot automatiquement.</p><div id="dv-impact-fields" class="dv-form-grid">'+IMPACT_DOMAINS.map(domain=>{const entry=d.impactAssessment?.domains?.[domain.id]||{};return '<label class="dv-span-2">'+esc(domain.label)+'<select data-impact-status="'+domain.id+'">'+IMPACT_STATUSES.map(status=>'<option'+(entry.status===status?' selected':'')+'>'+status+'</option>').join("")+'</select><textarea data-impact-comment="'+domain.id+'" rows="2" placeholder="Commentaire / justification">'+esc(entry.comment||"")+'</textarea></label>'}).join("")+'</div><label>Conclusion générale AQ<textarea id="dv-impact-rationale" rows="3">'+esc(d.impactAssessment?.rationale||"")+'</textarea></label><label>Évaluateur AQ<input id="dv-impact-author" value="'+esc(d.impactAssessment?.assessedBy||"")+'"></label><button class="dv-btn dv-btn-primary" id="dv-impact-save">Enregistrer l’évaluation d’impact</button><div id="dv-impact-approval" class="dv-callout"></div><hr><h3>Investigation structurée</h3><p class="dv-muted">Outils de collecte et de structuration des hypothèses. Aucun outil ne confirme automatiquement une cause racine.</p><form id="dv-investigation-create" class="dv-form"><div class="dv-form-grid"><label>Méthode d’investigation<select name="methodId">'+INVESTIGATION_METHODS.map(m=>'<option value="'+m.id+'">'+m.label+'</option>').join("")+'</select></label><input type="hidden" name="createdBy"><button class="dv-btn dv-btn-primary" type="submit">Créer l’espace d’investigation</button></form><div id="dv-investigation-workspaces"></div><hr><h3>Causes et conclusion de l’investigation</h3><p class="dv-muted">Une hypothèse reste potentielle tant qu’elle n’est pas étayée. Plusieurs causes racines et contributives peuvent être confirmées si chacune dispose de preuves et d’une justification.</p><div id="dv-causes-list"></div><form id="dv-cause-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type">'+CAUSE_TYPES.map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>Cause / hypothèse<input name="description" required></label></div><button class="dv-btn dv-btn-primary">Ajouter une cause potentielle</button></form><label>Conclusion RCA<textarea id="dv-rca-conclusion" rows="3">'+esc(d.rcaConclusion?.conclusion||"")+'</textarea></label><input type="hidden" id="dv-rca-author"><button type="button" class="dv-btn dv-btn-secondary" id="dv-rca-save">Enregistrer la conclusion RCA</button><hr><hr><h3>Vérification de l’efficacité</h3><p class="dv-muted">Contrôle distinct de l’exécution : critères, période d’observation et résultats doivent être documentés.</p><div id="dv-effectiveness-list"></div><form id="dv-effectiveness-form" class="dv-form"><div class="dv-form-grid"><label>Action terminée<select name="actionId"><option value="">Sélectionner une action terminée</option></select></label><label>Méthode<select name="method"><option>Revue documentaire</option><option>Observation terrain</option><option>Contrôle / essai</option><option>Analyse de tendance</option><option>Audit ciblé</option><option>Autre</option></select></label><label>Critères<input name="criteria" required></label><label>Période d’observation<input name="observationPeriod" required></label><label>Opérations observées<input name="operationsObserved" type="number" min="1" required></label><label>Résultat attendu<input name="expectedResult" required></label><label>Résultat observé<input name="observedResult" required></label><label>Responsable<input name="owner" required></label></div><button class="dv-btn dv-btn-primary">Enregistrer le contrôle</button></form><!-- Le plan d’action est désormais accessible depuis le registre des déviations. --><form id="dv-action-form" class="dv-form" hidden><div class="dv-form-grid"><label>Type<select name="type"><option>Correction</option><option>Corrective</option><option>Préventive</option><option>Confinement</option></select></label><label>Responsable<input name="owner" required></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description<input name="description" required></label></div><button class="dv-btn dv-btn-primary">Ajouter</button></form><p class="dv-muted">Actions enregistrées : '+(d.actions||[]).length+'</p></div></div>';
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 const risk=()=>{const r=assessRisk({G:$("#dv-g",dialog).value,O:$("#dv-o",dialog).value,D:$("#dv-d",dialog).value},db.grid,{rationales:{G:$("#dv-rg",dialog).value,O:$("#dv-ro",dialog).value,D:$("#dv-rd",dialog).value},assessedBy:currentActor()});$("#dv-result",dialog).textContent="NPR "+r.npr+" · "+r.severity;return r};
 if(d.risk){$("#dv-g",dialog).value=d.risk.G;$("#dv-o",dialog).value=d.risk.O;$("#dv-d",dialog).value=d.risk.D}
 if(d.riskAssessment){for(const k of ["G","O","D"])$("#dv-r"+k.toLowerCase(),dialog).value=d.riskAssessment.rationales[k]||"";$("#dv-risk-author",dialog).value=d.riskAssessment.assessedBy||""}
 if(d.risk)$("#dv-result",dialog).textContent="NPR "+d.risk.npr+" · "+d.risk.severity;
 $("#dv-risk-author",dialog).value=currentActor();
 $("#dv-risk-save",dialog).onclick=()=>{
  try{
   const assessment=risk();
   const updated=assessRisk({G:assessment.G,O:assessment.O,D:assessment.D},db.grid,{
    rationales:{G:$("#dv-rg",dialog).value,O:$("#dv-ro",dialog).value,D:$("#dv-rd",dialog).value},
    assessedBy:$("#dv-risk-author",dialog).value
   });
   d.risk={G:updated.G,O:updated.O,D:updated.D,npr:updated.npr,severity:updated.severity};
   d.riskAssessment=updated;d.riskGridVersion=updated.gridVersion;d.riskGridSnapshot=updated.gridSnapshot;
   d.riskValidated=false;d.status="Risque évalué — validation AQ requise";
   save("RISK_ASSESSED",d.number);
   $("#dv-risk-approval",dialog).textContent="Évaluation enregistrée. Une validation AQ distincte est nécessaire.";
  }catch(error){alert(error.message)}
 };
 $("#dv-risk-approval",dialog).innerHTML=d.riskValidated?"Évaluation validée par AQ : "+esc(d.riskAssessment?.validation?.validatedBy||"Identité historique non renseignée"):(d.riskAssessment?"Évaluation enregistrée, en attente de validation AQ.":"Aucune évaluation enregistrée.");
 if(d.riskAssessment&&!d.riskValidated){
  const approve=document.createElement("button");approve.className="dv-btn dv-btn-secondary";approve.textContent="Valider l’évaluation AQ";approve.onclick=()=>{
   const validatedBy=prompt("Identité de l’approbateur AQ :");if(!validatedBy?.trim())return;
   const comment=prompt("Commentaire / justification de validation AQ :");if(!comment?.trim())return;
   try{const approved=approveRiskAssessment(d,{validatedBy,comment});Object.assign(d,approved);save("RISK_ASSESSMENT_APPROVED",d.number);$("#dv-risk-approval",dialog).textContent="Évaluation validée par "+validatedBy.trim()+" (prototype local).";}catch(error){alert(error.message)}
  };$("#dv-risk-approval",dialog).append(approve);
 }
 const containmentList=$("#dv-containment-list",dialog);
 const renderContainment=()=>{containmentList.innerHTML=(d.containment||[]).map(m=>'<section class="dv-callout"><b>'+esc(m.type)+'</b> · '+esc(m.status)+'<p>'+esc(m.description)+'</p><small>Responsable : '+esc(m.owner)+' · Échéance : '+esc(m.dueDate)+'</small><div class="dv-form-actions">'+(m.status==="À réaliser"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-start="'+esc(m.id)+'">Démarrer</button>':'')+(m.status==="En cours"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-done="'+esc(m.id)+'">Déclarer réalisée</button>':'')+(m.status==="Réalisée — vérification requise"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-verify="'+esc(m.id)+'">Vérifier AQ</button>':'')+'</div>'+(m.completionComment?'<p>Exécution : '+esc(m.completionComment)+'</p>':'')+(m.verification?'<p>Vérification : '+esc(m.verification.decision)+' — '+esc(m.verification.comment)+'</p>':'')+'</section>').join("")};
 renderContainment();
 $("#dv-containment-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,addContainmentMeasure(d,{type:f.get("type"),description:f.get("description"),owner:companyUsers().find(u=>u.id===f.get("ownerId"))?.full_name||companyUsers().find(u=>u.id===f.get("ownerId"))?.username||"",dueDate:f.get("dueDate")},{actor:currentActor()}));
 const assigned=companyUsers().find(u=>u.id===f.get("ownerId"));
 if(!assigned)throw new Error("Le responsable sélectionné n’appartient pas à l’entreprise.");
 const created=d.containment[d.containment.length-1];
 window.QUALEXA_NOTIFICATIONS?.assignTask({solution:"DEVI",entityType:"Action immédiate",entityId:created.id,title:created.type,description:created.description,assigneeId:assigned.id,assigneeName:assigned.full_name||assigned.username,dueAt:created.dueDate,companyId:coreContext()?.company?.id});
 save("IMMEDIATE_ACTION_ASSIGNED",d.number);ev.currentTarget.reset();renderContainment();}catch(error){alert(error.message)}};
 containmentList.onclick=ev=>{const start=ev.target.closest("[data-cont-start]"),done=ev.target.closest("[data-cont-done]"),verify=ev.target.closest("[data-cont-verify]");try{if(start){Object.assign(d,updateContainmentMeasure(d,start.dataset.contStart,{status:"En cours",actor:"Utilisateur prototype"}));save("CONTAINMENT_STARTED",d.number)}else if(done){const comment=prompt("Compte rendu d'exécution et résultat observé :");if(!comment?.trim())return;Object.assign(d,updateContainmentMeasure(d,done.dataset.contDone,{status:"Réalisée — vérification requise",actor:"Utilisateur prototype",comment}));save("CONTAINMENT_COMPLETED",d.number)}else if(verify){const verifiedBy=prompt("Identité du vérificateur AQ :");if(!verifiedBy?.trim())return;const decision=prompt("Résultat : saisir Efficace ou Inefficace");if(!decision)return;const comment=prompt("Commentaire de vérification :");if(!comment?.trim())return;Object.assign(d,verifyContainmentMeasure(d,verify.dataset.contVerify,{verifiedBy,decision,comment}));save("CONTAINMENT_VERIFIED",d.number)}renderContainment();}catch(error){alert(error.message)}};
 $("#dv-impact-author",dialog).value=currentActor();
 $("#dv-impact-save",dialog).onclick=()=>{try{const entries=Object.fromEntries(IMPACT_DOMAINS.map(domain=>[domain.id,{status:dialog.querySelector('[data-impact-status="'+domain.id+'"]').value,comment:dialog.querySelector('[data-impact-comment="'+domain.id+'"]').value}]));d.impactAssessment=assessImpact(entries,{assessedBy:currentActor(),rationale:$("#dv-impact-rationale",dialog).value});d.impactValidated=false;d.status="Impact évalué — approbation AQ requise";save("IMPACT_ASSESSED",d.number);$("#dv-impact-approval",dialog).textContent="Évaluation d’impact enregistrée. Approbation AQ distincte requise.";}catch(error){alert(error.message)}};
 if(d.impactAssessment?.approval){$("#dv-impact-approval",dialog).textContent="Évaluation approuvée par "+d.impactAssessment.approval.approvedBy+" (prototype local).";}else if(d.impactAssessment){$("#dv-impact-approval",dialog).textContent="Évaluation enregistrée, en attente d’approbation AQ.";}else{$("#dv-impact-approval",dialog).textContent="Aucune évaluation d’impact enregistrée."}
 if(d.impactAssessment&&!d.impactAssessment.approval){
  const impactApprove=document.createElement("button");
  impactApprove.className="dv-btn dv-btn-secondary";
  impactApprove.textContent="Approuver l’évaluation d’impact";
  impactApprove.onclick=()=>{
   const approvedBy=prompt("Identité de l’approbateur AQ :");
   if(!approvedBy?.trim())return;
   const comment=prompt("Commentaire / justification de l’approbation :");
   if(!comment?.trim())return;
   try{
    Object.assign(d,approveImpactAssessment(d,{approvedBy,comment}));
    d.impactValidated=true;
    save("IMPACT_ASSESSMENT_APPROVED",d.number);
    $("#dv-impact-approval",dialog).textContent="Évaluation approuvée par "+approvedBy.trim()+" (prototype local).";
    impactApprove.remove();
   }catch(error){alert(error.message)}
  };
  $("#dv-impact-approval",dialog).append(impactApprove);
 }
 $("#dv-method-save",dialog).onclick=()=>{const selected=[...dialog.querySelectorAll(".dv-method-choice input:checked")].map(x=>x.value);if(["Majeure","Critique"].includes(d.risk?.severity)&&!selected.length){alert("Une méthode au minimum est obligatoire.");return}d.investigations=selected.map(id=>({id,createdAt:new Date().toISOString()}));save("INVESTIGATION_SELECTED",d.number);alert("Méthodes enregistrées.");};

 const invHost=$("#dv-investigation-workspaces",dialog);
 const renderInvestigations=()=>{invHost.innerHTML=(d.investigations||[]).map((inv,index)=>{const method=INVESTIGATION_METHODS.find(m=>m.id===inv.methodId);const entries=inv.entries||[];return '<section class="dv-callout"><b>'+esc(method?.label||inv.methodId)+' — '+esc(inv.title)+'</b><p>'+esc(inv.problem)+'</p><div class="dv-method-grid">'+entries.map(e=>'<article><b>'+esc(e.group||e.dimension||e.date||"Élément")+'</b><p>'+esc(e.content)+'</p><small>'+esc(e.createdBy)+'</small></article>').join("")+'</div><form class="dv-form" data-inv-entry="'+index+'"><div class="dv-form-grid">'+(method?.kind==="category"?'<label>Branche<select name="group">'+method.groups.map(x=>'<option>'+x+'</option>').join("")+'</select></label>':"")+(method?.kind==="qqoqccp"?'<label>Dimension<select name="dimension">'+["Qui","Quoi","Où","Quand","Comment","Combien","Pourquoi"].map(x=>'<option>'+x+'</option>').join("")+'</select></label>':"")+(method?.kind==="timeline"?'<label>Date / heure<input name="date" type="datetime-local" required></label>':"")+(["tree","why"].includes(method?.kind)&&entries.length?'<label>Élément parent<select name="parentId"><option value="">Racine</option>'+entries.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.content.slice(0,80))+'</option>').join("")+'</select></label>':"")+'<label class="dv-span-2">Nouvel élément<textarea name="content" required></textarea></label></div><button class="dv-btn dv-btn-secondary">Ajouter à l’analyse</button></form><form class="dv-form" data-inv-conclusion="'+index+'"><label>Conclusion<textarea name="conclusion" rows="2">'+esc(inv.conclusion||"")+'</textarea></label><button class="dv-btn dv-btn-secondary">Enregistrer la conclusion</button></form><small>'+entries.length+' élément(s) · '+esc(inv.status)+'</small></section>'}).join("")};
 renderInvestigations();
 $("#dv-investigation-create",dialog).onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();const f=new FormData(ev.currentTarget);try{d.investigations??=[];d.investigations.push(createInvestigation(f.get("methodId"),{title:INVESTIGATION_METHODS.find(m=>m.id===f.get("methodId"))?.label,problem:d.description,createdBy:currentActor()}));save("INVESTIGATION_CREATED",d.number);ev.currentTarget.reset();renderInvestigations()}catch(error){alert(error.message)}};
 invHost.onsubmit=ev=>{const ef=ev.target.closest("[data-inv-entry]"),cf=ev.target.closest("[data-inv-conclusion]");if(!ef&&!cf)return;ev.preventDefault();const f=new FormData(ev.target);try{const index=Number((ef||cf).dataset[ef?"invEntry":"invConclusion"]);if(ef){const inv=d.investigations[index];d.investigations[index]=addInvestigationEntry(inv,{content:f.get("content"),group:f.get("group"),dimension:f.get("dimension"),date:f.get("date"),parentId:f.get("parentId")},{actor:currentActor()});save("INVESTIGATION_ENTRY_ADDED",d.number)}else{d.investigations[index]=updateInvestigation(d.investigations[index],{conclusion:f.get("conclusion"),actor:currentActor()});save("INVESTIGATION_UPDATED",d.number)}renderInvestigations()}catch(error){alert(error.message)}};

 const causeHost=$("#dv-causes-list",dialog);
 const renderCauses=()=>{causeHost.innerHTML=(d.causes||[]).map(c=>'<section class="dv-callout"><b>'+esc(c.type)+' · '+esc(c.status)+'</b><p>'+esc(c.description)+'</p><small>Preuves liées : '+(c.evidenceIds?.length||0)+'</small><form class="dv-form" data-cause-evidence="'+esc(c.id)+'"><div class="dv-form-grid"><label>Référence preuve<input name="reference" required></label><label>Description preuve<input name="description" required></label></div><button class="dv-btn dv-btn-secondary">Lier une preuve</button></form><form class="dv-form" data-cause-status="'+esc(c.id)+'"><div class="dv-form-grid"><label>Statut<select name="status">'+CAUSE_STATUSES.map(x=>'<option'+(c.status===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label><label>Justification<textarea name="justification" required>'+esc(c.justification||"")+'</textarea></label></div><button class="dv-btn dv-btn-secondary">Enregistrer le statut</button></form></section>').join("")};
 renderCauses();
 $("#dv-cause-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,addCause(d,{description:f.get("description"),type:f.get("type"),actor:currentActor()}));save("CAUSE_CREATED",d.number);ev.currentTarget.reset();renderCauses()}catch(error){alert(error.message)}};
 causeHost.onsubmit=ev=>{const ef=ev.target.closest("[data-cause-evidence]"),sf=ev.target.closest("[data-cause-status]");if(!ef&&!sf)return;ev.preventDefault();const f=new FormData(ev.target);try{if(ef){Object.assign(d,linkCauseEvidence(d,ef.dataset.causeEvidence,{reference:f.get("reference"),description:f.get("description")},{actor:currentActor()}));save("CAUSE_EVIDENCE_LINKED",d.number)}else{Object.assign(d,updateCauseStatus(d,sf.dataset.causeStatus,{status:f.get("status"),justification:f.get("justification"),actor:currentActor()}));save("CAUSE_STATUS_CHANGED",d.number)}renderCauses()}catch(error){alert(error.message)}};
 $("#dv-rca-save",dialog).onclick=()=>{try{Object.assign(d,validateRcaConclusion(d,{conclusion:$("#dv-rca-conclusion",dialog).value,actor:currentActor()}));save("RCA_CONCLUDED",d.number);alert("Conclusion RCA enregistrée.")}catch(error){alert(error.message)}};
 const effSelect=$("#dv-effectiveness-form select[name=actionId]",dialog),effHost=$("#dv-effectiveness-list",dialog);
 (d.actions||[]).filter(a=>a.status==="Terminée — vérification requise").forEach(a=>{const o=document.createElement("option");o.value=a.id;o.textContent=(a.number||"Action")+" — "+a.description;effSelect.append(o)});
 const renderEff=()=>{effHost.innerHTML=(d.actions||[]).filter(a=>a.effectiveness).map(a=>'<section class="dv-callout"><b>'+esc(a.number)+' · '+esc(a.effectiveness.status)+'</b><p>'+esc(a.effectiveness.criteria)+'</p>'+(a.effectiveness.conclusion?'<p>'+esc(a.effectiveness.conclusion.decision)+' — '+esc(a.effectiveness.conclusion.comment)+'</p>':'<button type="button" class="dv-btn dv-btn-secondary" data-eff-conclude="'+esc(a.id)+'">Conclure</button>')+(a.followUpRequired?'<p>Suivi requis : '+esc(a.followUpRequired.reason)+'</p>':'')+'</section>').join("")};
 renderEff();
 $("#dv-effectiveness-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,createEffectivenessCheck(d,f.get("actionId"),{criteria:f.get("criteria"),method:f.get("method"),observationPeriod:f.get("observationPeriod"),operationsObserved:Number(f.get("operationsObserved")),expectedResult:f.get("expectedResult"),observedResult:f.get("observedResult"),owner:f.get("owner"),actor:currentActor()}));save("EFFECTIVENESS_CHECK_CREATED",d.number);renderEff()}catch(error){alert(error.message)}};
 effHost.onclick=ev=>{const btn=ev.target.closest("[data-eff-conclude]");if(!btn)return;try{const decision=prompt("Conclusion : Efficace ou Inefficace");if(!decision)return;Object.assign(d,concludeEffectivenessCheck(d,btn.dataset.effConclude,{decision,comment:prompt("Justification :")||"",verifiedBy:prompt("Vérificateur AQ :")||""}));save("EFFECTIVENESS_CONCLUDED",d.number);renderEff()}catch(error){alert(error.message)}};

}
function actionPlan(id,root){
 const d=db.deviations.find(x=>x.id===id);if(!d)return;
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" type="button" aria-label="Fermer">×</button><span class="dv-kicker">PLAN D’ACTION</span><h2>'+esc(d.number)+'</h2><p class="dv-muted">Les actions sont attribuées à un utilisateur de l’entreprise et ajoutées à sa liste de tâches.</p><div class="dv-callout">'+(d.actions||[]).map(a=>'<p><b>'+esc(a.type)+'</b> · '+esc(a.status)+'<br>'+esc(a.description)+'<br>Responsable : '+esc(a.owner)+' · Échéance : '+esc(a.dueDate)+(a.observation?'<br>Observation : '+esc(a.observation):"")+'</p>').join("")+'</div><form id="dv-plan-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type"><option>Correction</option><option>Corrective</option><option>Préventive</option><option>Confinement</option><option>Sécurisation</option></select></label><label>Responsable<select name="ownerId" required><option value="">Sélectionner un utilisateur</option>'+userOptions()+'</select></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description de l’action *<textarea name="description" rows="3" required></textarea></label><label class="dv-span-2">Observation<textarea name="observation" rows="2" placeholder="Information complémentaire facultative"></textarea></label></div><button class="dv-btn dv-btn-primary" type="submit">Ajouter au plan d’action</button></form></div>';
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 $("#dv-plan-form",dialog).onsubmit=ev=>{ev.preventDefault();ev.stopPropagation();const f=new FormData(ev.currentTarget),assigned=companyUsers().find(u=>u.id===f.get("ownerId"));if(!assigned){alert("Sélectionne un utilisateur actif de l’entreprise.");return}
 try{const updated=createAction(d,{type:f.get("type"),description:f.get("description"),owner:assigned.full_name||assigned.username,dueDate:f.get("dueDate"),actor:currentActor()});const created=updated.actions[updated.actions.length-1];created.observation=String(f.get("observation")||"").trim();Object.assign(d,updated);window.QUALEXA_NOTIFICATIONS?.assignTask({solution:"DEVI",entityType:"Action",entityId:created.id,title:created.type+" — "+d.number,description:created.description,assigneeId:assigned.id,assigneeName:assigned.full_name||assigned.username,dueAt:created.dueDate,companyId:coreContext()?.company?.id});save("ACTION_ASSIGNED",d.number);dialog.close();render(root,"deviations")}catch(error){alert(error.message)}};
}
function settings(host,root){
 const maxNpr=()=>["G","O","D"].reduce((p,k)=>p*Math.max(...db.grid.scales[k].map(x=>Number(x.value))),1);
 const scaleMarkup=k=>'<fieldset><legend>'+k+'</legend><div data-scale="'+k+'">'+db.grid.scales[k].map(x=>'<div class="dv-scale-row" data-scale-row><b>'+x.value+'</b><input data-level-value type="hidden" value="'+x.value+'"><input data-level-label value="'+esc(x.label)+'" required aria-label="Libellé '+k+' niveau '+x.value+'"><button type="button" class="dv-btn dv-btn-small" data-remove-level="'+k+'">Retirer</button></div>').join("")+'</div><button type="button" class="dv-btn dv-btn-secondary" data-add-level="'+k+'">＋ Ajouter un niveau</button></fieldset>';
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PARAMÉTRAGE AQ</span><h2>Grille G × O × D</h2><p>Les niveaux, leurs libellés et les seuils NPR sont configurables. Les évaluations enregistrées conservent leur grille d’origine.</p></div></div>'+card("Échelles et seuils NPR",'<form id="dv-grid" class="dv-form"><div class="dv-grid-settings">'+["G","O","D"].map(scaleMarkup).join("")+'</div><h3>Seuils NPR</h3><div class="dv-thresholds">'+db.grid.thresholds.map((t,i)=>'<label>Classe '+(i+1)+'<span><input name="min'+i+'" type="number" min="1" value="'+t.min+'" required> à <input name="max'+i+'" type="number" min="1" value="'+t.max+'" required> <input name="severity'+i+'" value="'+esc(t.severity)+'" aria-label="Libellé classe '+(i+1)+'" required></span></label>').join("")+'</div><p class="dv-muted">NPR maximal selon les échelles actuelles : <b id="dv-max-npr">'+maxNpr()+'</b>. Les seuils doivent couvrir toute la plage sans chevauchement.</p><button class="dv-btn dv-btn-primary">Enregistrer la grille AQ</button></form>')+card("Règles d’investigation",'<ul><li>Déviation mineure : outil d’investigation facultatif.</li><li>Déviation majeure ou critique : au moins un outil structuré obligatoire.</li><li>AMDEC reste réservée à l’évaluation des risques.</li></ul>');
 const form=$("#dv-grid",host);
 const recalc=()=>{const max=["G","O","D"].reduce((p,k)=>p*Math.max(...[...form.querySelectorAll('[data-scale="'+k+'"] [data-level-value]')].map(x=>Number(x.value))),1);$("#dv-max-npr",host).textContent=max;form.elements.max2.value=max};
 form.onclick=ev=>{
  const add=ev.target.closest("[data-add-level]"),remove=ev.target.closest("[data-remove-level]");
  if(add){const key=add.dataset.addLevel,container=form.querySelector('[data-scale="'+key+'"]'),rows=[...container.querySelectorAll("[data-scale-row]")];if(rows.length>=10){alert("Dix niveaux maximum par échelle.");return}const value=Math.max(0,...rows.map(row=>Number(row.querySelector("[data-level-value]").value)))+1;const row=document.createElement("div");row.className="dv-scale-row";row.setAttribute("data-scale-row","");row.innerHTML='<b>'+value+'</b><input data-level-value type="hidden" value="'+value+'"><input data-level-label value="Nouveau niveau" required aria-label="Libellé '+key+' niveau '+value+'"><button type="button" class="dv-btn dv-btn-small" data-remove-level="'+key+'">Retirer</button>';container.append(row);recalc()}
  if(remove){const container=form.querySelector('[data-scale="'+remove.dataset.removeLevel+'"]');if(container.querySelectorAll("[data-scale-row]").length<=2){alert("Deux niveaux minimum par échelle.");return}remove.closest("[data-scale-row]").remove();[...container.querySelectorAll("[data-scale-row]")].forEach((row,index)=>{const value=index+1;row.querySelector("b").textContent=value;row.querySelector("[data-level-value]").value=value;row.querySelector("[data-level-label]").setAttribute("aria-label","Libellé "+remove.dataset.removeLevel+" niveau "+value)});recalc()}
 };
 form.onsubmit=ev=>{
  ev.preventDefault();
  const g=structuredClone(db.grid);
  for(const key of ["G","O","D"])g.scales[key]=[...form.querySelectorAll('[data-scale="'+key+'"] [data-scale-row]')].map((row,index)=>({value:index+1,label:String(row.querySelector("[data-level-label]").value||"").trim()}));
  g.thresholds=g.thresholds.map((t,index)=>({min:Number(form.elements["min"+index].value),max:Number(form.elements["max"+index].value),severity:String(form.elements["severity"+index].value||"").trim()})).sort((a,b)=>a.min-b.min);
  g.version=Number(g.version||0)+1;
  const errors=validateRiskConfiguration(g);if(errors.length){alert(errors.join("\n"));return}
  db.grid=g;save("RISK_GRID_UPDATED","Version "+g.version);render(root,"settings");
 };
}
export function mountDevi(root){
 const link=document.createElement("link");link.rel="stylesheet";link.href=new URL("./devi.css",import.meta.url).href;document.head.append(link);
 root.classList.remove("hidden");root.innerHTML='<div class="dv-app"><header class="dv-header"><div><span class="dv-kicker">QUALEXA / QUALITY MANAGEMENT</span><h1>DEVI <small>Deviation Management</small></h1></div><div class="dv-header-right"><span class="dv-local">● ENVIRONNEMENT LOCAL</span><button class="dv-btn dv-btn-light" data-back>← Espace QUALEXA</button></div></header><nav class="dv-nav"><button class="active" data-page="dashboard">Vue générale</button><button data-page="declare">Déclarer un événement</button><button data-page="events">Événements</button><button data-page="incidents">Incidents AQ</button><button data-page="deviations">Déviations</button><button data-page="investigations">Investigations</button><button data-page="actions">Actions</button><button data-page="my-tasks">Mes tâches</button><button data-page="settings">Configuration AQ</button></nav><main class="dv-main" id="dv-content"></main><footer class="dv-footer">Prototype fonctionnel local · Données conservées dans ce navigateur · Non validé pour usage GMP</footer></div>';
 root.querySelector("[data-back]").onclick=()=>{root.classList.add("hidden");root.dispatchEvent(new CustomEvent("devi:back",{bubbles:true}))};
 root.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>nav(root,b.dataset.page));render(root,"dashboard");
}
