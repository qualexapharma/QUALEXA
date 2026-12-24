import { createRealization, validateChecklist, INSPECT_TYPES, FINDING_LEVELS } from "./inspect-domain.js";
export const Q_INSPECT_VERSION="0.2.0";
const STORAGE_KEY="qualexa.q-inspect.local.v1";
const esc=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
const read=()=>{try{return JSON.parse(localStorage.getItem(STORAGE_KEY)||'{"models":[],"records":[]}');}catch{return {models:[],records:[]};}};
const write=data=>localStorage.setItem(STORAGE_KEY,JSON.stringify(data));

/** Monte Q-INSPECT dans son espace isolé. Le stockage local est réservé au prototype. */
export function mountQInspect(root,{user=null}={}){
 if(!root)throw new TypeError("Q_INSPECT_ROOT_REQUIRED");
 const data=read(),userName=user?.full_name||user?.name||user?.username||"Utilisateur QUALEXA";
 root.innerHTML=`
 <div class="qis-shell">
  <header class="qis-header"><div class="qis-brand"><span class="qis-mark">QI</span><span><strong>QUALEXA Q-INSPECT</strong><small>AUDIT & INSPECTION MANAGEMENT</small></span></div><div class="qis-head-right"><span>${esc(userName)}</span><button class="qis-btn qis-light" data-back>← Retour aux solutions</button></div></header>
  <main class="qis-main">
   <section class="qis-hero"><div><span class="qis-eyebrow">QUALITY ASSURANCE · GMP</span><h1>Observer. Évaluer. Améliorer.</h1><p>Un espace unique pour construire les check-lists, réaliser les audits et inspections, puis suivre les constats.</p></div><div class="qis-hero-count"><b data-total>0</b><span>RÉALISATIONS</span></div></section>
   <nav class="qis-tabs" aria-label="Navigation Q-INSPECT"><button class="active" data-tab="overview">Vue générale</button><button data-tab="models">Check-lists</button><button data-tab="new">Nouvelle réalisation</button><button data-tab="register">Registre</button><button data-tab="findings">Suivi des écarts</button></nav>
   <div class="qis-notice" role="status">Prototype de développement : données conservées dans ce navigateur uniquement. Ne pas utiliser comme enregistrement GMP officiel.</div>
   <section data-page="overview" class="qis-page"><div class="qis-kpis"><article><span>Audits</span><b data-kpi="audit">0</b></article><article><span>Inspections</span><b data-kpi="inspection">0</b></article><article><span>Écarts ouverts</span><b data-kpi="open">0</b></article><article><span>Modèles actifs</span><b data-kpi="models">0</b></article></div><div class="qis-panel"><h2>Démarrage rapide</h2><p>Crée d'abord un modèle de check-list, puis utilise-le pour lancer un audit ou une inspection inopinée.</p><div class="qis-actions"><button class="qis-btn qis-primary" data-go="models">Créer une check-list</button><button class="qis-btn qis-secondary" data-go="new">Nouvelle réalisation</button></div></div><div class="qis-panel"><h2>Dernières réalisations</h2><div data-recent class="qis-empty">Aucune réalisation enregistrée.</div></div></section>
   <section data-page="models" class="qis-page" hidden><div class="qis-page-head"><div><span class="qis-eyebrow">BIBLIOTHÈQUE</span><h2>Modèles de check-lists</h2><p>Un modèle commun, réutilisable pour les audits et/ou les inspections.</p></div><button class="qis-btn qis-primary" data-create-model>+ Nouveau modèle</button></div><div class="qis-model-toolbar"><input type="search" data-model-search placeholder="Rechercher un modèle…"><select data-model-filter aria-label="Filtrer les modèles"><option value="all">Tous les modèles</option><option value="active">Actifs</option><option value="archived">Archivés</option></select></div><div data-model-list class="qis-card-list"></div>
    <dialog class="qis-dialog" data-model-dialog><form method="dialog" data-model-form><div class="qis-dialog-head"><h2 data-model-dialog-title>Créer un modèle</h2><button type="button" class="qis-close" data-close-model>×</button></div><input type="hidden" name="modelId"><label>Nom du modèle *<input name="title" required maxlength="140" placeholder="Ex. Inspection des locaux de production"></label><label>Utilisation<select name="type"><option value="both">Audit et inspection</option><option value="audit">Audit uniquement</option><option value="inspection">Inspection inopinée uniquement</option></select></label><label>Mode<select name="mode"><option value="standard">Standard — structure administrée</option><option value="free">Free — structure personnalisable</option></select></label><label>Titres des colonnes *<input name="columns" required value="Point de contrôle | Constat | Résultat | Commentaire"><small>Sépare les titres par le caractère |. Les mêmes colonnes s'appliquent à tous les chapitres.</small></label><label>Chapitres et points de contrôle *<textarea name="chapters" rows="8" required placeholder="Locaux\n- État général des surfaces\n- Séparation des flux\nPersonnel\n- Tenue et hygiène"></textarea><small>Un chapitre par ligne sans tiret ; les points commencent par « - ».</small></label><p class="qis-error" data-model-error></p><div class="qis-dialog-actions"><button type="button" class="qis-btn qis-secondary" data-close-model>Annuler</button><button class="qis-btn qis-primary" type="submit">Enregistrer le modèle</button></div></form></dialog>
   </section>
   <section data-page="new" class="qis-page" hidden><div class="qis-page-head"><div><span class="qis-eyebrow">NOUVEAU DOSSIER</span><h2>Démarrer une réalisation</h2><p>Choisis le type de réalisation et le modèle adapté.</p></div></div><form class="qis-panel qis-create-form" data-create-form><label>Type *<select name="type" required><option value="inspection">Inspection inopinée</option><option value="audit">Audit</option></select></label><label>Modèle *<select name="model" required data-model-select></select></label><div class="qis-form-grid"><label>Date<input name="date" type="date" required></label><label>Site / entreprise<input name="site" required></label><label>Local / service / périmètre<input name="location" required></label><label>Auditeur / inspecteur<input name="auditor" required value="${esc(userName)}"></label></div><button class="qis-btn qis-primary" type="submit">Créer et commencer →</button><p class="qis-error" data-create-error></p></form></section>
   <section data-page="register" class="qis-page" hidden><div class="qis-page-head"><div><span class="qis-eyebrow">HISTORIQUE</span><h2>Registre des réalisations</h2></div><input type="search" data-search placeholder="Rechercher une référence, un site…"></div><div class="qis-table-wrap"><table><thead><tr><th>Référence</th><th>Type</th><th>Site / périmètre</th><th>Date</th><th>Modèle</th><th>Statut</th><th></th></tr></thead><tbody data-record-rows></tbody></table></div></section>
   <section data-page="findings" class="qis-page" hidden><div class="qis-page-head"><div><span class="qis-eyebrow">CONSTATS</span><h2>Suivi des écarts</h2><p>Les constats saisis dans les réalisations sont regroupés ici.</p></div></div><div class="qis-table-wrap"><table><thead><tr><th>Réalisation</th><th>Constat</th><th>Criticité</th><th>Action</th><th>Responsable</th><th>Échéance</th><th>État</th></tr></thead><tbody data-finding-rows></tbody></table></div></section>
   <section data-page="record" class="qis-page" hidden><button class="qis-btn qis-secondary" data-back-register>← Retour au registre</button><div data-record-detail></div></section>
  </main><footer class="qis-footer">QUALEXA Q-INSPECT · VERSION ${Q_INSPECT_VERSION} · Prototype local</footer>
 </div>`;
 const $=selector=>root.querySelector(selector);
 let currentRecordId=null;
 let editingModelId=null;
 const save=()=>{write(data);render();};
 function go(page){root.querySelectorAll("[data-page]").forEach(el=>el.hidden=el.dataset.page!==page);root.querySelectorAll("[data-tab]").forEach(el=>el.classList.toggle("active",el.dataset.tab===page||(page==="record"&&el.dataset.tab==="register")));if(page==="new")fillModelSelect();}
 function render(){
  $("[data-total]").textContent=data.records.length;
  $("[data-kpi=audit]").textContent=data.records.filter(r=>r.type==="audit").length;
  $("[data-kpi=inspection]").textContent=data.records.filter(r=>r.type==="inspection").length;
  $("[data-kpi=open]").textContent=data.records.reduce((n,r)=>n+r.responses.filter(x=>x.finding&&!x.resolved).length,0);
  $("[data-kpi=models]").textContent=data.models.length;
  $("[data-recent]").innerHTML=data.records.length?data.records.slice(-5).reverse().map(r=>`<button class="qis-record-link" data-open-record="${esc(r.id)}"><b>${esc(r.reference)}</b><span>${esc(r.metadata.site)} · ${esc(r.modelSnapshot.title)}</span></button>`).join(""):'<div class="qis-empty">Aucune réalisation enregistrée.</div>';
  const modelQuery=$("[data-model-search]")?.value.toLowerCase()||"";
  const modelFilter=$("[data-model-filter]")?.value||"all";
  const visibleModels=data.models.filter(m=>(modelFilter==="all"||(modelFilter==="archived"?m.archived:!m.archived))&&[m.title,m.type,m.mode].join(" ").toLowerCase().includes(modelQuery));
  $("[data-model-list]").innerHTML=visibleModels.length?visibleModels.map(m=>`<article class="qis-model-card ${m.archived?"is-archived":""}"><div><span class="qis-model-tag">${esc(m.mode.toUpperCase())} · V${m.version} ${m.archived?"· ARCHIVÉ":""}</span><h3>${esc(m.title)}</h3><p>${m.chapters.length} chapitre(s) · ${m.chapters.reduce((n,c)=>n+c.items.length,0)} point(s) · ${m.columns.length} colonne(s) · ${m.type==="both"?"Audit & inspection":m.type==="audit"?"Audit":"Inspection"}</p></div><div class="qis-model-actions"><button class="qis-btn qis-secondary" data-edit-model="${esc(m.id)}" ${m.archived?"disabled":""}>Modifier</button><button class="qis-btn qis-secondary" data-duplicate-model="${esc(m.id)}">Dupliquer</button><button class="qis-btn qis-secondary" data-use-model="${esc(m.id)}" ${m.archived?"disabled":""}>Utiliser</button><button class="qis-btn qis-quiet" data-archive-model="${esc(m.id)}">${m.archived?"Réactiver":"Archiver"}</button></div></article>`).join(""):'<div class="qis-empty">Aucun modèle correspondant. Crée une check-list ou modifie les filtres.</div>';
  const query=$("[data-search]")?.value.toLowerCase()||"";
  const records=data.records.filter(r=>[r.reference,r.metadata.site,r.metadata.location,r.modelSnapshot.title].join(" ").toLowerCase().includes(query));
  $("[data-record-rows]").innerHTML=records.length?records.slice().reverse().map(r=>`<tr><td><b>${esc(r.reference)}</b></td><td>${r.type==="audit"?"Audit":"Inspection"}</td><td>${esc(r.metadata.site)}<small>${esc(r.metadata.location)}</small></td><td>${esc(r.metadata.date)}</td><td>${esc(r.modelSnapshot.title)}</td><td>${esc(statusLabel(r.status))}</td><td><button class="qis-link" data-open-record="${esc(r.id)}">Ouvrir</button></td></tr>`).join(""):'<tr><td colspan="7">Aucune réalisation.</td></tr>';
  const findings=data.records.flatMap(r=>r.responses.filter(x=>x.finding).map(x=>({...x,reference:r.reference})));
  $("[data-finding-rows]").innerHTML=findings.length?findings.map(f=>`<tr><td>${esc(f.reference)}</td><td>${esc(f.finding)}</td><td>${esc(levelLabel(f.level))}</td><td>${esc(f.action)}</td><td>${esc(f.responsible)}</td><td>${esc(f.dueDate)}</td><td>${f.resolved?"Clôturé":"Ouvert"}</td></tr>`).join(""):'<tr><td colspan="7">Aucun constat enregistré.</td></tr>';
  fillModelSelect();
 }
 const statusLabel=s=>({draft:"Brouillon",in_progress:"En cours",completed:"Terminé",closed:"Clôturé"}[s]||s);
 const levelLabel=s=>({critical:"Critique",major:"Majeur",minor:"Mineur",observation:"Observation"}[s]||"—");
 function fillModelSelect(){const select=$("[data-model-select]");if(!select)return;const type=$("[data-create-form]")?.elements.type.value||"inspection";const available=data.models.filter(m=>!m.archived&&(m.type==="both"||m.type===type));select.innerHTML=available.length?available.map(m=>`<option value="${esc(m.id)}">${esc(m.title)} · V${m.version}</option>`).join(""):'<option value="">Aucun modèle compatible — crée un modèle</option>';}
 function parseModelForm(form,previous=null){
  const fields=new FormData(form),chapters=[];let chapter=null;
  for(const raw of String(fields.get("chapters")||"").split(/\r?\n/)){const line=raw.trim();if(!line)continue;if(line.startsWith("-")&&chapter)chapter.items.push({label:line.slice(1).trim()});else{chapter={title:line,items:[]};chapters.push(chapter);}}
  return {id:previous?.id||globalThis.crypto?.randomUUID?.()||String(Date.now()),title:fields.get("title"),type:fields.get("type"),mode:fields.get("mode"),columns:String(fields.get("columns")).split("|").map(x=>x.trim()).filter(Boolean),chapters,version:previous?previous.version+1:1,archived:false,createdAt:previous?.createdAt||new Date().toISOString(),updatedAt:new Date().toISOString()};
 }
 function modelToEditor(model){
  const form=$("[data-model-form]");form.elements.title.value=model.title;form.elements.type.value=model.type;form.elements.mode.value=model.mode;
  form.elements.columns.value=model.columns.join(" | ");
  form.elements.chapters.value=model.chapters.map(ch=>[ch.title,...ch.items.map(item=>"- "+item.label)].join("\n")).join("\n");
  form.elements.modelId.value=model.id;
 }
 function openModelEditor(model=null){
  editingModelId=model?.id||null;const form=$("[data-model-form]");form.reset();form.elements.modelId.value=model?.id||"";
  $("[data-model-dialog-title]").textContent=model?"Modifier le modèle · nouvelle version":"Créer un modèle";
  if(model)modelToEditor(model);else{form.elements.columns.value="Point de contrôle | Constat | Résultat | Commentaire";}
  $("[data-model-error]").textContent="";$("[data-model-dialog]").showModal();
 }
 function openRecord(id){const record=data.records.find(r=>r.id===id);if(!record)return;currentRecordId=id;go("record");const host=$("[data-record-detail]");host.innerHTML=`<div class="qis-page-head"><div><span class="qis-eyebrow">${record.type==="audit"?"AUDIT":"INSPECTION INOPINÉE"}</span><h2>${esc(record.reference)}</h2><p>${esc(record.metadata.site)} · ${esc(record.metadata.location)} · ${esc(record.metadata.date)}</p></div><span class="qis-status">${esc(statusLabel(record.status))}</span></div>${record.modelSnapshot.chapters.map((ch,chapterIndex)=>`<section class="qis-panel qis-checklist-section"><h3>${esc(ch.title)}</h3><div class="qis-table-wrap qis-checklist-wrap"><table class="qis-checklist-table"><thead><tr><th>N° de l'écart</th><th>Consigne</th><th>Constat</th><th>Actions</th><th>Responsable d'action</th><th>Deadline</th><th>Écart levé</th></tr></thead><tbody>${ch.items.map((item,itemIndex)=>{const answer=record.responses.find(x=>x.itemId===item.id);return `<tr data-response-id="${esc(item.id)}"><td class="qis-check-number">${String(itemIndex+1).padStart(2,"0")}</td><td class="qis-check-instruction">${esc(item.label)}</td><td><textarea data-field="finding" rows="2" aria-label="Constat">${esc(answer?.finding)}</textarea></td><td><textarea data-field="action" rows="2" aria-label="Actions">${esc(answer?.action)}</textarea></td><td><input data-field="responsible" aria-label="Responsable d'action" value="${esc(answer?.responsible)}"></td><td><input type="date" data-field="dueDate" aria-label="Deadline" value="${esc(answer?.dueDate)}"></td><td><select data-field="resolved" aria-label="Écart levé"><option value="false" ${!answer?.resolved?"selected":""}>Non</option><option value="true" ${answer?.resolved?"selected":""}>Oui</option></select></td></tr>`;}).join("")}</tbody></table></div></section>`).join("")}}<div class="qis-detail-actions"><button class="qis-btn qis-secondary" data-save-record>Enregistrer le brouillon</button><button class="qis-btn qis-primary" data-complete-record>Terminer la réalisation</button></div><p class="qis-help">Les champs sont enregistrés explicitement. La clôture d'un dossier doit suivre la procédure qualité applicable.</p>`;
  host.querySelectorAll("[data-save-record],[data-complete-record]").forEach(button=>button.addEventListener("click",()=>saveRecord(button.hasAttribute("data-complete-record"))));
 }
 function saveRecord(complete){const record=data.records.find(r=>r.id===currentRecordId);if(!record)return;root.querySelectorAll("[data-response-id]").forEach(card=>{const response=record.responses.find(x=>x.itemId===card.dataset.responseId);if(!response)return;card.querySelectorAll("[data-field]").forEach(field=>{const key=field.dataset.field;response[key]=key==="resolved"?field.value==="true":field.value.trim();});});record.status=complete?"completed":"in_progress";record.updatedAt=new Date().toISOString();record.history.push({at:record.updatedAt,event:complete?"completed":"updated",by:userName});save();openRecord(record.id);}
 root.addEventListener("click",event=>{
  const tab=event.target.closest("[data-tab]");if(tab){go(tab.dataset.tab);return;}
  const goButton=event.target.closest("[data-go]");if(goButton){go(goButton.dataset.go);return;}
  if(event.target.closest("[data-create-model]")){openModelEditor();return;}
  if(event.target.closest("[data-close-model]")){$("[data-model-dialog]").close();return;}
  const edit=event.target.closest("[data-edit-model]");if(edit){const model=data.models.find(x=>x.id===edit.dataset.editModel);if(model)openModelEditor(model);return;}
  const duplicate=event.target.closest("[data-duplicate-model]");if(duplicate){const source=data.models.find(x=>x.id===duplicate.dataset.duplicateModel);if(source){const copy=JSON.parse(JSON.stringify(source));copy.id=globalThis.crypto?.randomUUID?.()||String(Date.now());copy.title="Copie de "+source.title;copy.version=1;copy.archived=false;copy.createdAt=copy.updatedAt=new Date().toISOString();data.models.push(copy);save();}return;}
  const archive=event.target.closest("[data-archive-model]");if(archive){const model=data.models.find(x=>x.id===archive.dataset.archiveModel);if(model){model.archived=!model.archived;model.updatedAt=new Date().toISOString();save();}return;}
  const use=event.target.closest("[data-use-model]");if(use){const m=data.models.find(x=>x.id===use.dataset.useModel);if(m){$("[data-create-form]").elements.model.value=m.id;go("new");}return;}
  const open=event.target.closest("[data-open-record]");if(open){openRecord(open.dataset.openRecord);return;}
  if(event.target.closest("[data-back-register]")){go("register");return;}
  if(event.target.closest("[data-back]")){root.dispatchEvent(new CustomEvent("inspect:back",{bubbles:true}));return;}
 });
 $("[data-model-form]").addEventListener("submit",event=>{event.preventDefault();const previous=data.models.find(m=>m.id===editingModelId)||null;const model=parseModelForm(event.currentTarget,previous),checked=validateChecklist(model);if(!checked.valid){$("[data-model-error]").textContent=checked.errors.join(" ");return;}if(previous){Object.assign(previous,checked.model);}else{data.models.push(checked.model);}$("[data-model-dialog]").close();save();go("models");});
 $("[data-model-search]").addEventListener("input",render);
 $("[data-model-filter]").addEventListener("change",render);
 $("[data-create-form]").elements.type.addEventListener("change",fillModelSelect);
 $("[data-create-form]").addEventListener("submit",event=>{event.preventDefault();const form=event.currentTarget,model=data.models.find(x=>x.id===form.elements.model.value);if(!model){$("[data-create-error]").textContent="Aucun modèle compatible. Crée d'abord une check-list.";return;}const record=createRealization({type:form.elements.type.value,model,metadata:Object.fromEntries(["date","site","location","auditor"].map(k=>[k,form.elements[k].value])),existing:data.records,now:new Date()});data.records.push(record);save();openRecord(record.id);});
 $("[data-search]").addEventListener("input",render);
 $("[data-back-register]").addEventListener("click",()=>go("register"));
 root.addEventListener("inspect:back",()=>{});
 const back=()=>{root.dispatchEvent(new CustomEvent("inspect:back",{bubbles:true}));};
 // Le bouton de retour est délégué pour rester valide après les changements de page.
 root.querySelector("[data-back]").addEventListener("click",back);
 go("overview");render();
}
