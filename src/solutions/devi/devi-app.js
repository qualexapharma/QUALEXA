import {DEFAULT_GOD,INVESTIGATION_TOOLS,calculateRisk,nextNumber} from "./devi-domain.js";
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
function makeDev(e){return {id:crypto.randomUUID(),number:nextNumber("DEV",db.deviations),eventId:e.id,eventNumber:e.number,description:e.description,companyId:e.companyId,structureId:e.structureId,reference:e.reference,createdAt:new Date().toISOString(),status:"À compléter",risk:null,riskValidated:false,investigations:[],actions:[]}}
function render(root,page){
 const host=$("#dv-content",root);if(!host)return;
 const open=db.deviations.filter(d=>!["Clôturée","Annulée"].includes(d.status));
 const pending=db.incidents.filter(i=>i.status==="En attente AQ");
 const stats='<div class="dv-stats"><article><span>Événements</span><b>'+db.events.length+'</b><small>Déclarations reçues</small></article><article><span>Incidents en attente AQ</span><b>'+pending.length+'</b><small>Qualification obligatoire</small></article><article><span>Déviations ouvertes</span><b>'+open.length+'</b><small>Dossiers en cours</small></article><article><span>Actions non vérifiées</span><b>'+db.deviations.reduce((n,d)=>n+d.actions.filter(a=>a.status!=="Vérifiée").length,0)+'</b><small>Suivi des actions</small></article></div>';
 const events=[...db.events].reverse().map(e=>'<tr><td><b>'+esc(e.number)+'</b></td><td>'+esc(e.observedAt.replace("T"," "))+'</td><td>'+esc(e.companyId)+' / '+esc(e.structureId)+'</td><td>'+esc(e.description)+'</td><td>'+esc(e.orientation)+'</td><td>'+esc(e.status)+'</td><td><button class="dv-btn dv-btn-small" data-view-event="'+e.id+'">Voir</button></td></tr>');
 const incidents=[...db.incidents].reverse().map(i=>'<tr><td><b>'+esc(i.number)+'</b></td><td>'+esc(i.eventNumber)+'</td><td>'+esc(i.description)+'</td><td>'+esc(i.status)+'</td><td>'+(i.status==="En attente AQ"?'<button class="dv-btn dv-btn-primary dv-btn-small" data-aq="dev" data-id="'+i.id+'">Requalifier en déviation</button> <button class="dv-btn dv-btn-small" data-aq="no" data-id="'+i.id+'">Non-déviation</button>':'—')+'</td></tr>');
 const devRows=[...db.deviations].reverse().map(d=>'<tr><td><b>'+esc(d.number)+'</b></td><td>'+esc(d.createdAt.slice(0,10))+'</td><td>'+esc(d.description)+'</td><td>'+(d.risk?d.risk.npr:"À évaluer")+'</td><td>'+badge(d.risk?.severity)+'</td><td>'+esc(d.status)+'</td><td><button class="dv-btn dv-btn-small" data-open="'+d.id+'">Ouvrir</button></td></tr>');
 if(page==="dashboard")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">TABLEAU DE BORD</span><h2>Pilotage des événements qualité</h2><p>Déclarations, qualification AQ et suivi des déviations.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Nouvelle déclaration</button></div>'+stats+card("Derniers événements",table(["Référence","Observation","Entreprise / structure","Description","Orientation","Statut",""],events.slice(0,6)))+card("Déviations récentes",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows.slice(0,6)));
 if(page==="declare")declaration(host,root);
 if(page==="events")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">REGISTRE</span><h2>Événements déclarés</h2><p>Déclaration simple, qualification différée si nécessaire.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Déclarer</button></div>'+card("Registre des événements",table(["Référence","Observation","Entreprise / structure","Description","Orientation","Statut",""],events));
 if(page==="incidents")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">QUALIFICATION AQ</span><h2>Incidents à évaluer</h2><p>Tout incident non initié directement comme déviation passe par l'évaluation AQ.</p></div></div>'+card("File AQ",table(["Référence","Événement source","Description","Statut","Décision AQ"],incidents));
 if(page==="deviations")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DOSSIERS QUALITÉ</span><h2>Registre des déviations</h2></div></div>'+card("Déviations",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows));
 if(page==="investigations")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">CAUSES RACINES</span><h2>Outils d’investigation</h2><p>AMDEC est séparée : elle sert à l'évaluation des risques.</p></div></div>'+card("Méthodes disponibles",'<div class="dv-method-grid">'+INVESTIGATION_TOOLS.map(t=>'<article><b>'+t.label+'</b><p>Outil d’analyse structuré à renseigner dans le dossier de déviation.</p><span class="dv-tag">Investigation</span></article>').join("")+'</div>')+card("Déviations majeures et critiques",table(["Référence","Date","Description","NPR","Criticité","Statut",""],devRows.filter((r,i)=>["Majeure","Critique"].includes([...db.deviations].reverse()[i]?.risk?.severity)));
 if(page==="actions"){const acts=db.deviations.flatMap(d=>d.actions.map(a=>'<tr><td>'+esc(d.number)+'</td><td>'+esc(a.description)+'</td><td>'+esc(a.type)+'</td><td>'+esc(a.owner)+'</td><td>'+esc(a.dueDate)+'</td><td>'+esc(a.status)+'</td></tr>'));host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PLAN D’ACTIONS</span><h2>Actions liées aux déviations</h2></div></div>'+card("Actions",table(["Déviation","Action","Type","Responsable","Échéance","Statut"],acts))}
 if(page==="settings")settings(host,root);
 host.querySelectorAll("[data-page-go]").forEach(b=>b.onclick=()=>nav(root,b.dataset.pageGo));
 host.querySelectorAll("[data-aq]").forEach(b=>b.onclick=()=>aqDecision(b.dataset.id,b.dataset.aq,root));
 host.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>detail(b.dataset.open,root));
 host.querySelectorAll("[data-view-event]").forEach(b=>b.onclick=()=>{const e=db.events.find(x=>x.id===b.dataset.viewEvent);alert(e.number+"\nObservation : "+e.observedAt+"\nSaisie : "+e.createdAt+"\n"+e.companyId+" / "+e.structureId+"\n"+e.description)});
}
function nav(root,p){root.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));render(root,p)}
function declaration(host,root){
 const draftKey="qualexa.devi.event-draft.v1";
 const draft=(()=>{try{return JSON.parse(localStorage.getItem(draftKey)||"{}")}catch{return {}}})();
 const types=["Production / processus","Conditionnement","Contrôle qualité","Microbiologie","Équipement","Maintenance","Métrologie","Nettoyage","Documentation","Validation","Stockage","Fournisseur","Système informatique","BPF","Autre"];
 const sources=["Observation directe","Contrôle en cours de processus","Contrôle qualité","Audit / inspection","Réclamation","E-Logbook","Autre"];
 const val=(name,fallback="")=>esc(draft[name]??fallback);
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DÉCLARATION RAPIDE</span><h2>Déclarer un événement qualité</h2><p>Décrire les faits observés. La qualification définitive sera réalisée selon le circuit AQ.</p></div></div>'+
 '<form id="dv-form" class="dv-card dv-form" novalidate>'+
 '<div class="dv-callout"><b>Déclaration en un seul écran.</b> Renseigne les faits disponibles. Les informations inconnues peuvent être complétées ultérieurement.</div>'+
 '<div class="dv-section-heading"><span>01</span><div><b>Identification</b><small>Origine et contexte de l’événement</small></div></div>'+
 '<div class="dv-form-grid">'+
 '<label>Date et heure d’observation *<input name="observedAt" type="datetime-local" value="'+val("observedAt",now())+'" required></label>'+
 '<label>Date et heure de saisie<input name="createdAtDisplay" value="'+new Date().toLocaleString()+'" readonly></label>'+
 '<label>Entreprise *<input name="companyId" value="'+val("companyId")+'" autocomplete="organization" required></label>'+
 '<label>Site / structure *<input name="structureId" value="'+val("structureId")+'" required></label>'+
 '<label>Département<input name="department" value="'+val("department")+'"></label>'+
 '<label>Déclarant<input name="reporter" value="'+val("reporter")+'" placeholder="Identité issue de CORE à terme"></label>'+
 '<label>Source de l’événement<select name="source">'+sources.map(x=>'<option'+(draft.source===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Catégorie de l’événement<select name="type">'+types.map(x=>'<option'+(draft.type===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '</div>'+
 '<div class="dv-section-heading"><span>02</span><div><b>Description factuelle</b><small>Décrire ce qui a été constaté, sans supposer la cause</small></div></div>'+
 '<label class="dv-block-label">Description de l’événement *<textarea name="description" rows="5" minlength="10" required placeholder="Que s’est-il passé ? Où ? Dans quelle activité ? Comment l’événement a-t-il été constaté ?">'+val("description")+'</textarea></label>'+
 '<div class="dv-section-heading"><span>03</span><div><b>Éléments concernés</b><small>Renseigner uniquement les éléments connus à ce stade</small></div></div>'+
 '<div class="dv-form-grid">'+
 '<label>Produit<input name="product" value="'+val("product")+'"></label>'+
 '<label>DCI<input name="dci" value="'+val("dci")+'"></label>'+
 '<label>Lot(s)<input name="lots" value="'+val("lots")+'" placeholder="Un ou plusieurs lots"></label>'+
 '<label>Équipement<input name="equipment" value="'+val("equipment")+'"></label>'+
 '<label>Ligne / zone<input name="location" value="'+val("location")+'"></label>'+
 '<label>Opération concernée<input name="operation" value="'+val("operation")+'"></label>'+
 '<label>Matière / article<input name="material" value="'+val("material")+'"></label>'+
 '<label>Référence documentaire<input name="documentReference" value="'+val("documentReference")+'"></label>'+
 '</div>'+
 '<div class="dv-section-heading"><span>04</span><div><b>Pièces justificatives</b><small>Photos et documents disponibles</small></div></div>'+
 '<label class="dv-block-label">Ajouter des fichiers<input name="files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"></label>'+
 '<div id="dv-file-list" class="dv-file-list"><span class="dv-muted">Aucun fichier sélectionné.</span></div>'+
 '<p class="dv-muted">Prototype local : seuls les noms, formats et tailles des fichiers seront conservés. Le contenu des fichiers n’est pas encore stocké.</p>'+
 '<div class="dv-section-heading"><span>05</span><div><b>Orientation initiale</b><small>Cette orientation ne remplace pas la qualification AQ</small></div></div>'+
 '<div class="dv-orientation"><label><input type="radio" name="orientation" value="incident" '+(draft.orientation!=="deviation"?"checked":"")+'> <span><b>Incident</b><small>Évaluation AQ obligatoire avant clôture.</small></span></label>'+
 '<label><input type="radio" name="orientation" value="deviation" '+(draft.orientation==="deviation"?"checked":"")+'> <span><b>Déviation</b><small>Initier directement un dossier de déviation.</small></span></label></div>'+
 '<div class="dv-form-actions"><button type="button" class="dv-btn dv-btn-secondary" id="dv-save-draft">Enregistrer le brouillon</button><button type="submit" class="dv-btn dv-btn-primary">Soumettre la déclaration</button><span id="dv-draft-status" class="dv-muted" role="status">Brouillon local disponible</span></div>'+
 '<div id="dv-form-error" class="dv-form-error" role="alert" aria-live="polite"></div></form>';
 const form=$("#dv-form",host),fileInput=form.elements.files,fileList=$("#dv-file-list",host);
 const values=()=>Object.fromEntries([...new FormData(form).entries()].filter(([k])=>k!=="files"&&k!=="createdAtDisplay"));
 const persistDraft=()=>{const data=values();localStorage.setItem(draftKey,JSON.stringify({...data,savedAt:new Date().toISOString()}));$("#dv-draft-status",host).textContent="Brouillon enregistré localement · "+new Date().toLocaleTimeString()};
 const updateFiles=()=>{const files=[...fileInput.files];fileList.innerHTML=files.length?files.map(f=>'<span class="dv-file-chip">'+esc(f.name)+' · '+Math.ceil(f.size/1024)+' Ko</span>').join(""):'<span class="dv-muted">Aucun fichier sélectionné.</span>'};
 form.addEventListener("input",()=>{persistDraft()});
 form.addEventListener("change",()=>{persistDraft();updateFiles()});
 $("#dv-save-draft",host).onclick=()=>{persistDraft();alert("Brouillon enregistré dans ce navigateur. Il pourra être repris sur ce même navigateur.")};
 fileInput.addEventListener("change",updateFiles);updateFiles();
 form.onsubmit=ev=>{
  ev.preventDefault();
  const data=values(),errors=[];
  if(!data.observedAt)errors.push("La date et l’heure d’observation sont obligatoires.");
  if(new Date(data.observedAt).getTime()>Date.now())errors.push("La date d’observation ne peut pas être dans le futur.");
  if(!data.companyId.trim())errors.push("L’entreprise est obligatoire.");
  if(!data.structureId.trim())errors.push("Le site / la structure est obligatoire.");
  if(data.description.trim().length<10)errors.push("La description doit contenir au moins 10 caractères.");
  if(errors.length){$("#dv-form-error",host).textContent=errors.join(" ");return}
  const createdAt=new Date().toISOString();
  const e={id:crypto.randomUUID(),number:nextNumber("EVT",db.events),createdAt,observedAt:data.observedAt,observedDate:data.observedAt.slice(0,10),observedTime:data.observedAt.slice(11,16),companyId:data.companyId.trim(),structureId:data.structureId.trim(),department:data.department.trim(),reporter:data.reporter.trim(),source:data.source,type:data.type,description:data.description.trim(),product:data.product.trim(),dci:data.dci.trim(),lots:data.lots.trim(),equipment:data.equipment.trim(),location:data.location.trim(),operation:data.operation.trim(),material:data.material.trim(),documentReference:data.documentReference.trim(),orientation:data.orientation,attachments:[...fileInput.files].map(f=>({name:f.name,size:f.size,type:f.type,lastModified:f.lastModified})),status:"Soumis"};
  db.events.push(e);
  if(e.orientation==="incident"){db.incidents.push({id:crypto.randomUUID(),number:nextNumber("INC",db.incidents),eventId:e.id,eventNumber:e.number,description:e.description,status:"En attente AQ",createdAt});e.status="En attente AQ"}
  else{const d=makeDev(e);db.deviations.push(d);e.deviationId=d.id;e.status="Déviation initiée"}
  save("EVENT_DECLARED",e.number);localStorage.removeItem(draftKey);
  alert("Déclaration enregistrée : "+e.number);
  nav(root,e.orientation==="incident"?"incidents":"deviations");
 };
}
function aqDecision(id,choice,root){const i=db.incidents.find(x=>x.id===id),e=db.events.find(x=>x.id===i.eventId);if(choice==="no"){const reason=prompt("Justification AQ — obligatoire :");if(!reason?.trim())return;i.status="Non-déviation — clôture à approuver";i.aqDecision={decision:"Non-déviation",reason,at:new Date().toISOString()};e.status="Non-déviation évaluée"}
 else{const d=makeDev(e);d.status="À compléter par le déclarant";db.deviations.push(d);i.deviationId=d.id;i.status="Demande envoyée au déclarant";i.aqDecision={decision:"Déviation",at:new Date().toISOString()};e.status="Requalifié en déviation"}
 save("AQ_INCIDENT_DECISION",i.number);render(root,"incidents")}
function detail(id,root){
 const d=db.deviations.find(x=>x.id===id);if(!d)return;
 const opts=k=>db.grid.scales[k].map(x=>'<option value="'+x.value+'">'+x.value+' — '+esc(x.label)+'</option>').join("");
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" aria-label="Fermer">×</button><div class="dv-detail"><span class="dv-kicker">DOSSIER DE DÉVIATION</span><h2>'+esc(d.number)+'</h2><p>'+esc(d.description)+'</p><h3>Évaluation G × O × D</h3><div class="dv-detail-grid"><label>Gravité G<select id="dv-g">'+opts("G")+'</select></label><label>Occurrence O<select id="dv-o">'+opts("O")+'</select></label><label>Détectabilité D<select id="dv-d">'+opts("D")+'</select></label></div><div id="dv-result" class="dv-risk-result">Cotation à calculer</div><button class="dv-btn dv-btn-primary" id="dv-risk-save">Calculer et soumettre à validation AQ</button><hr><h3>Méthode d’investigation</h3><p class="dv-muted">Mineure : facultatif. Majeure / critique : au moins un outil. AMDEC est exclue des méthodes RCA.</p><div class="dv-method-grid">'+INVESTIGATION_TOOLS.map(t=>'<label class="dv-method-choice"><input type="checkbox" value="'+t.id+'"> '+t.label+'</label>').join("")+'</div><button class="dv-btn dv-btn-primary" id="dv-method-save">Enregistrer les méthodes</button><hr><h3>Ajouter une action</h3><form id="dv-action-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type"><option>Correction</option><option>Corrective</option><option>Préventive</option><option>Confinement</option></select></label><label>Responsable<input name="owner" required></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description<input name="description" required></label></div><button class="dv-btn dv-btn-primary">Ajouter</button></form><p class="dv-muted">Actions enregistrées : '+d.actions.length+'</p></div></div>';
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 const risk=()=>{const r=calculateRisk({G:$("#dv-g",dialog).value,O:$("#dv-o",dialog).value,D:$("#dv-d",dialog).value},db.grid);$("#dv-result",dialog).textContent="NPR "+r.npr+" · "+r.severity;return r};
 if(d.risk){$("#dv-g",dialog).value=d.risk.G;$("#dv-o",dialog).value=d.risk.O;$("#dv-d",dialog).value=d.risk.D;risk()}
 ["#dv-g","#dv-o","#dv-d"].forEach(s=>$(s,dialog).onchange=risk);
 $("#dv-risk-save",dialog).onclick=()=>{d.risk=risk();d.riskGridVersion=db.grid.version;d.riskValidated=confirm("Valider AQ cette cotation ? (prototype local, sans signature réglementaire)");if(d.riskValidated)d.status="Investigation / traitement";save("RISK_ASSESSED",d.number);dialog.close();render(root,"deviations")};
 $("#dv-method-save",dialog).onclick=()=>{const selected=[...dialog.querySelectorAll(".dv-method-choice input:checked")].map(x=>x.value);if(["Majeure","Critique"].includes(d.risk?.severity)&&!selected.length){alert("Une méthode au minimum est obligatoire.");return}d.investigations=selected.map(id=>({id,createdAt:new Date().toISOString()}));save("INVESTIGATION_SELECTED",d.number);alert("Méthodes enregistrées.");};
 $("#dv-action-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);d.actions.push({id:crypto.randomUUID(),type:f.get("type"),owner:f.get("owner"),dueDate:f.get("dueDate"),description:f.get("description"),status:"À faire"});save("ACTION_CREATED",d.number);dialog.close();render(root,"deviations")};
}
function settings(host,root){
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PARAMÉTRAGE AQ</span><h2>Grille G × O × D</h2><p>Grille initiale fournie et configurable. Les dossiers conservent la version utilisée.</p></div></div>'+card("Échelles et seuils NPR",'<form id="dv-grid" class="dv-form"><div class="dv-grid-settings">'+["G","O","D"].map(k=>'<fieldset><legend>'+k+'</legend>'+db.grid.scales[k].map(x=>'<label>'+x.value+'<input name="'+k+x.value+'" value="'+esc(x.label)+'" required></label>').join("")+'</fieldset>').join("")+'</div><h3>Seuils NPR</h3><div class="dv-thresholds">'+db.grid.thresholds.map((t,i)=>'<label>'+t.severity+' <span><input name="min'+i+'" type="number" min="1" value="'+t.min+'"> à <input name="max'+i+'" type="number" min="1" value="'+t.max+'"></span></label>').join("")+'</div><p class="dv-muted">Les seuils 1–20 / 21–50 / 51–125 sont des valeurs initiales de démonstration, à confirmer et approuver par l’AQ.</p><button class="dv-btn dv-btn-primary">Enregistrer la version</button></form>')+card("Règles",'<ul><li>Mineure : investigation facultative.</li><li>Majeure : au moins un outil obligatoire.</li><li>Critique : un seul outil suffit.</li><li>AMDEC : évaluation des risques uniquement.</li></ul>');
 $("#dv-grid",host).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget),g=structuredClone(db.grid);["G","O","D"].forEach(k=>g.scales[k]=g.scales[k].map(x=>({...x,label:String(f.get(k+x.value)).trim()})));g.thresholds=g.thresholds.map((t,i)=>({...t,min:Number(f.get("min"+i)),max:Number(f.get("max"+i))})).sort((a,b)=>a.min-b.min);for(let i=0;i<g.thresholds.length;i++)if(g.thresholds[i].min>g.thresholds[i].max||(i&&g.thresholds[i].min<=g.thresholds[i-1].max)){alert("Seuils invalides ou chevauchants.");return}g.version++;db.grid=g;save("RISK_GRID_UPDATED","Version "+g.version);render(root,"settings")};
}
export function mountDevi(root){
 const link=document.createElement("link");link.rel="stylesheet";link.href=new URL("./devi.css",import.meta.url).href;document.head.append(link);
 root.classList.remove("hidden");root.innerHTML='<div class="dv-app"><header class="dv-header"><div><span class="dv-kicker">QUALEXA / QUALITY MANAGEMENT</span><h1>DEVI <small>Deviation Management</small></h1></div><div class="dv-header-right"><span class="dv-local">● ENVIRONNEMENT LOCAL</span><button class="dv-btn dv-btn-light" data-back>← Espace QUALEXA</button></div></header><nav class="dv-nav"><button class="active" data-page="dashboard">Vue générale</button><button data-page="declare">Déclarer un événement</button><button data-page="events">Événements</button><button data-page="incidents">Incidents AQ</button><button data-page="deviations">Déviations</button><button data-page="investigations">Investigations</button><button data-page="actions">Actions</button><button data-page="settings">Configuration AQ</button></nav><main class="dv-main" id="dv-content"></main><footer class="dv-footer">Prototype fonctionnel local · Données conservées dans ce navigateur · Non validé pour usage GMP</footer></div>';
 root.querySelector("[data-back]").onclick=()=>{root.classList.add("hidden");root.dispatchEvent(new CustomEvent("devi:back",{bubbles:true}))};
 root.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>nav(root,b.dataset.page));render(root,"dashboard");
}
