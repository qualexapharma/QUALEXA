import { createRiskiApi } from "./riski-api.js";
import { validateAnalysisInput } from "./riski-analysis.js";
import { buildSeverityOccurrenceMatrix } from "./riski-matrix.js";
import { openAnalysisPdf } from "./riski-report.js";
import { summarizeRiskPortfolio, filterRiskAnalyses } from "./riski-dashboard.js";
import { buildReviewChecklist, buildActionFollowUp, summarizeReviewGovernance } from "./riski-governance.js";
import { exportRiskPortfolioCsv } from "./riski-export.js";
export const Q_RISKI_VERSION = "1.22";
// Échappe les valeurs utilisateur avant leur insertion dans le HTML.
 const esc = value => String(value ?? "").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
// Convertit les statuts techniques en libellés français destinés à l'interface.
 const label = status => ({draft:"Brouillon",in_review:"En revue",approved:"Approuvée",closed:"Clôturée",archived:"Archivée"}[status]||status||"—");
// Monte l'interface Q-RISKI dans le conteneur fourni et raccorde ses interactions.
 export function mountQRiski(root,{user=null}={}){
 if(!root)throw new TypeError("Q_RISKI_ROOT_REQUIRED");
 const api=createRiskiApi();
 const name=esc(user?.full_name||user?.name||user?.username||"Utilisateur QUALEXA");
 root.innerHTML=`
 <div class="qri-shell">
  <header class="qri-header"><div class="qri-brand"><span class="qri-mark">RK</span><span><strong>QUALEXA Q-RISKI</strong><small>QUALITY RISK MANAGEMENT · LOCAL DEV</small></span></div><div class="qri-header-actions"><span class="qri-user">${name}</span><button class="qri-button qri-button-light" type="button" data-qri-back>← Retour aux Q-APP</button></div></header>
  <main class="qri-main">
   <section class="qri-hero"><div><span class="qri-eyebrow">GESTION DES RISQUES QUALITÉ</span><h1>Analyser. Évaluer. Maîtriser.</h1><p>Création et suivi des analyses AMDEC simples et développées, avec justification des cotations et réévaluation du risque résiduel.</p></div><div class="qri-hero-version"><span>VERSION</span><strong>1.22</strong><small>AMDEC simple & développée</small></div></section>
   <section class="qri-section qri-dashboard"><div class="qri-section-heading"><div><span class="qri-eyebrow">ESPACE DE TRAVAIL</span><h2>Mes analyses de risques</h2></div><button class="qri-button qri-button-primary" type="button" data-qri-new>+ Nouvelle analyse</button></div>
    <div class="qri-status-line" data-qri-status role="status">Connexion au service Q-RISKI…</div>
    <div class="qri-kpi-grid" data-qri-kpis aria-label="Indicateurs du portefeuille"><article><span>Analyses</span><strong>0</strong></article><article><span>Risques identifiés</span><strong>0</strong></article><article><span>Actions en retard</span><strong>0</strong></article><article><span>NPR initial maximal</span><strong>—</strong></article></div>
    <section class="qri-followup-panel" data-qri-followup aria-live="polite"></section>
    <div class="qri-toolbar"><input type="search" data-qri-search placeholder="Rechercher une analyse…" aria-label="Rechercher une analyse"><select data-qri-method aria-label="Filtrer par méthode"><option value="">Toutes les méthodes</option><option value="amdec_simple">AMDEC simple</option><option value="amdec_developpee">AMDEC développée</option></select><select data-qri-state aria-label="Filtrer par statut"><option value="">Tous les statuts</option><option value="draft">Brouillon</option><option value="in_review">En revue</option><option value="approved">Approuvée</option><option value="closed">Clôturée</option><option value="archived">Archivée</option></select><label class="qri-date-filter">Modifiées depuis<input type="date" data-qri-from></label><label class="qri-date-filter">Jusqu’au<input type="date" data-qri-to></label><button class="qri-button qri-button-light" type="button" data-qri-export-csv>Exporter CSV</button><button class="qri-button qri-button-light qri-refresh" type="button" data-qri-refresh>Actualiser</button></div>
    <div class="qri-table-wrap"><table class="qri-table"><thead><tr><th>Référence</th><th>Titre</th><th>Méthode</th><th>Processus</th><th>Statut</th><th>Dernière modification</th><th></th></tr></thead><tbody data-qri-rows><tr><td colspan="7">Chargement des analyses…</td></tr></tbody></table></div>
   </section>
   <section class="qri-section qri-method-grid"><article class="qri-method-card"><span class="qri-method-code">AMDEC / 01</span><h3>AMDEC simple</h3><p>Défaillances, causes, effets, cotations S/O/D et NPR calculé automatiquement.</p></article><article class="qri-method-card qri-method-featured"><span class="qri-method-code">AMDEC / 02</span><h3>AMDEC développée</h3><p>Analyse détaillée, justifications obligatoires, actions multiples et calcul indépendant du risque résiduel.</p></article></section>
   <section class="qri-panel" data-qri-detail hidden></section>
   <dialog class="qri-dialog" data-qri-create-dialog><form method="dialog" class="qri-dialog-inner" data-qri-create-form><div class="qri-dialog-head"><div><span class="qri-eyebrow">NOUVEAU DOSSIER</span><h2>Créer une analyse</h2></div><button class="qri-icon-button" type="button" data-qri-close aria-label="Fermer">×</button></div><label>Titre de l'analyse *<input name="title" required maxlength="240" placeholder="Ex. : Analyse AMDEC du processus de remplissage"></label><label>Méthodologie *<select name="method" required><option value="amdec_simple">AMDEC simple</option><option value="amdec_developpee">AMDEC développée</option></select></label><label>Objectif *<textarea name="objective" required rows="2"></textarea></label><label>Périmètre *<textarea name="scope" required rows="2"></textarea></label><div class="qri-form-grid"><label>Processus / activité<input name="processName"></label><label>Département<input name="department"></label></div><p class="qri-form-error" data-qri-create-error></p><div class="qri-dialog-actions"><button type="button" class="qri-button qri-button-light" data-qri-close>Annuler</button><button type="submit" class="qri-button qri-button-primary">Créer l'analyse</button></div></form></dialog>
  </main><footer class="qri-footer">QUALEXA Q-RISKI · AMDEC · Module autonome</footer>
 </div>`;
// Recherche un élément dans le périmètre DOM de Q-RISKI.
  const $=selector=>root.querySelector(selector);
 const status=$("[data-qri-status]"),rows=$("[data-qri-rows]"),dialog=$("[data-qri-create-dialog]"),detail=$("[data-qri-detail]"),kpis=$("[data-qri-kpis]");
 let analyses=[];let editingAnalysisId=null;
// Affiche un message d'état accessible avec son niveau visuel.
  const setStatus=(message,kind="info")=>{status.textContent=message;status.className="qri-status-line "+kind;};
 // Construit les critères courants du registre et de la période de modification.
 const filters=()=>({query:$("[data-qri-search]").value.trim(),method:$("[data-qri-method]").value,status:$("[data-qri-state]").value,from:$("[data-qri-from]").value,to:$("[data-qri-to]").value});
 // Actualise les indicateurs à partir des seuls dossiers déjà retournés par le serveur.
 function renderDashboard(){
  const summary=summarizeRiskPortfolio(analyses);
  kpis.innerHTML=`<article><span>Analyses</span><strong>${summary.totalAnalyses}</strong><small>${summary.activeAnalyses} actives</small></article><article><span>Risques identifiés</span><strong>${summary.totalRisks}</strong><small>${summary.risksWithResidualScore} réévalués</small></article><article><span>Actions en retard</span><strong>${summary.overdueActions}</strong><small>Selon échéances renseignées</small></article><article><span>NPR initial maximal</span><strong>${summary.highestInitialNpr||"—"}</strong><small>Sur les dossiers chargés</small></article>`;
  const followUp=buildActionFollowUp(analyses);
  const governance=summarizeReviewGovernance(analyses);
  const labels={overdue:"En retard",due_today:"À échéance aujourd'hui",due_soon:"À échéance sous 7 jours",no_due_date:"Sans échéance",scheduled:"Planifiée",not_applicable:"Terminée / non applicable"};
  const host=$("[data-qri-followup]");
  host.innerHTML='<div class="qri-section-heading"><h3>Suivi prioritaire des actions</h3><small>'+followUp.length+' action(s)</small></div>'+(followUp.length?followUp.slice(0,8).map(item=>'<article class="qri-followup-row"><div><strong>'+esc(item.description||"Action sans description")+'</strong><small>'+esc(item.analysisNumber)+' · '+esc(item.failureMode)+'</small></div><span class="qri-state">'+esc(labels[item.dueState]||item.dueState)+'</span><small>'+esc(item.responsible||"Responsable non défini")+'</small></article>').join(""):'<p>Aucune action enregistrée dans les analyses chargées.</p>');
  host.insertAdjacentHTML("afterbegin", '<div class="qri-section-heading"><h3>Gouvernance des réexamens</h3></div><div class="qri-kpi-grid"><article><span>En retard</span><strong>'+governance.overdue+'</strong></article><article><span>À réexaminer aujourd’hui</span><strong>'+governance.dueToday+'</strong></article><article><span>Planifiés</span><strong>'+governance.scheduled+'</strong></article><article><span>Sans planification</span><strong>'+governance.notScheduled+'</strong></article></div>');
 }
// Affiche le registre après application des critères de recherche et de filtrage.
  function renderRows(){
  const visible=filterRiskAnalyses(analyses,filters());
  rows.innerHTML=visible.length?visible.map(a=>`<tr><td><strong>${esc(a.analysis_number)}</strong></td><td>${esc(a.title)}</td><td>${a.method==="amdec_developpee"?"AMDEC développée":"AMDEC simple"}</td><td>${esc(a.process_name||"—")}</td><td><span class="qri-state">${esc(label(a.status))}</span></td><td>${a.updated_at?new Date(a.updated_at).toLocaleDateString("fr-FR"):"—"}</td><td><button class="qri-link" data-qri-open="${esc(a.id)}" type="button">Ouvrir →</button></td></tr>`).join(""):'<tr><td colspan="7">Aucune analyse correspondant aux critères.</td></tr>';
 }
// Recharge les analyses depuis l'API sécurisée sans utiliser de stockage navigateur.
  async function load(){
  setStatus("Chargement depuis le service sécurisé…");
  try{analyses=await api.list(filters());if(!Array.isArray(analyses))analyses=analyses?.items||[];renderRows();renderDashboard();setStatus(analyses.length+" analyse(s) chargée(s) depuis le registre local de développement.","success");}
  catch(error){analyses=[];renderRows();renderDashboard();setStatus(error.status===503?"Le service de données Q-RISKI n'est pas encore raccordé au serveur authentifié. Aucune donnée n'est enregistrée dans le navigateur.":error.status===401?"Session expirée : reconnecte-toi pour accéder aux analyses.":error.status===403?"Accès refusé par les habilitations CORE.":"Impossible de charger les analyses : "+error.message,"warning");}
 }
// Prépare et ouvre le formulaire de création d'une analyse.
  function openCreate(){editingAnalysisId=null;const form=$("[data-qri-create-form]");form.reset();$("[data-qri-create-error]").textContent="";dialog.showModal();dialog.querySelector("[name=title]").focus();}
// Préremplit le formulaire avec les données d'une analyse encore en brouillon.
  function openEdit(a){editingAnalysisId=a.id;const form=$("[data-qri-create-form]");for(const key of ["title","method","objective","scope"])form.elements[key].value=a[key]??"";form.elements.processName.value=a.process_name??"";form.elements.department.value=a.department??"";$("[data-qri-create-error]").textContent="";dialog.showModal();dialog.querySelector("[name=title]").focus();}
// Ferme la boîte de dialogue de création ou de modification.
  function closeCreate(){dialog.close();}
// Construit la fiche détaillée, la matrice et le registre des risques d'une analyse.
  function renderDetail(a){
  const risks=a.risks||[];
  const roles=Array.isArray(user?.roles)?user.roles:[user?.role].filter(Boolean);
  const permissions=[...(user?.moduleAccess||[]),...(user?.module_access||[]),...(user?.module_permissions||[])].map(String);
  const canApprove=roles.includes("global_admin")||roles.includes("quality_assurance")||permissions.includes("riski:approve");
  const canClose=roles.includes("global_admin")||permissions.includes("riski:close");
  const matrix=buildSeverityOccurrenceMatrix(risks);
  const matrixMarkup=matrix.rows.map(row=>`<div class="qri-matrix-row"><b class="qri-matrix-axis">${row[0].severity}</b>${row.map(cell=>`<div class="qri-matrix-cell" data-count="${Math.min(cell.count,5)}"><strong>${cell.count}</strong><small>${cell.risks.map(r=>`NPR ${r.initialNpr}`).join(" · ")||"—"}</small></div>`).join("")}</div>`).join("");
  detail.hidden=false;
  detail.innerHTML=`<div class="qri-detail-head"><div><span class="qri-eyebrow">${esc(a.analysis_number)} · ${esc(label(a.status))}</span><h2>${esc(a.title)}</h2><p>${esc(a.objective||"")}</p>${a.workflow_comment?`<p class="qri-workflow-comment"><b>Dernier commentaire :</b> ${esc(a.workflow_comment)}</p>`:""}</div><div class="qri-detail-actions"><button type="button" class="qri-button qri-button-light" data-qri-export-pdf>Exporter PDF</button><button type="button" class="qri-button qri-button-light" data-qri-history>Historique</button>${a.status==="draft"?'<button type="button" class="qri-button qri-button-light" data-qri-edit>Modifier</button><button type="button" class="qri-button qri-button-primary" data-qri-transition="in_review">Soumettre à revue</button>':""}${a.status==="in_review"&&canApprove?'<button type="button" class="qri-button qri-button-primary" data-qri-transition="approved">Approuver</button><button type="button" class="qri-button qri-button-light" data-qri-transition="draft">Retourner en correction</button>':""}${a.status==="approved"&&canClose?'<button type="button" class="qri-button qri-button-primary" data-qri-transition="closed">Clôturer</button>':""}<button type="button" class="qri-button qri-button-light" data-qri-archive>Archiver</button><button type="button" class="qri-button qri-button-light" data-qri-detail-close>Fermer</button></div></div>
  <section class="qri-review-checklist"><div class="qri-section-heading"><h3>Liste de contrôle du réexamen</h3><small>Confirmation requise pour enregistrer</small></div><form data-qri-review-form><div class="qri-form-grid"><label>Date du réexamen<input type="date" name="reviewedAt" value="${new Date().toISOString().slice(0,10)}" required></label><label>Intervalle avant le prochain réexamen (jours)<input type="number" name="intervalDays" min="1" max="3650" value="${Number(a.review_interval_days)||365}" required></label></div><fieldset><legend>Points vérifiés</legend><div class="qri-review-items">${buildReviewChecklist(a).map(item=>'<label><input type="checkbox" name="confirmedItemIds" value="'+esc(item.id)+'" required> '+esc(item.label)+'</label>').join("")}</div></fieldset><label>Conclusion du réexamen<textarea name="conclusion" rows="3" required placeholder="Conclusion et décision…"></textarea></label><p class="qri-form-error" data-qri-review-error role="alert"></p><button type="submit" class="qri-button qri-button-primary">Enregistrer le réexamen</button></form><div data-qri-review-history><p>Chargement des réexamens enregistrés…</p></div></section>
  <div class="qri-detail-meta"><span><b>Méthode</b>${a.method==="amdec_developpee"?"AMDEC développée":"AMDEC simple"}</span><span><b>Processus</b>${esc(a.process_name||"—")}</span><span><b>Périmètre</b>${esc(a.scope||"—")}</span></div><section class="qri-matrix-panel"><div class="qri-section-heading"><h3>Cartographie des risques · Gravité × Occurrence</h3><small>La détectabilité reste intégrée au NPR</small></div><div class="qri-matrix"><div class="qri-matrix-row"><b class="qri-matrix-axis">S / O</b>${matrix.severityScale.map(v=>`<b class="qri-matrix-head">${v}</b>`).join("")}</div>${matrixMarkup}</div><div class="qri-matrix-legend">Chaque case indique le nombre de risques et leur NPR initial. Cette cartographie ne définit aucun seuil d’acceptabilité.</div></section>
  <div class="qri-section-heading"><h3>Évaluation des risques</h3>${a.status==="draft"?'<button type="button" class="qri-button qri-button-primary" data-qri-add-risk>+ Ajouter un risque</button>':""}</div>
  <div class="qri-table-wrap"><table class="qri-table qri-risk-table"><thead><tr><th>Étape / élément</th><th>Mode de défaillance</th><th>Causes</th><th>Effets</th><th>S</th><th>O</th><th>D</th><th>NPR initial</th><th>Actions</th><th>S résiduel</th><th>O résiduel</th><th>D résiduel</th><th>NPR résiduel</th></tr></thead><tbody>${risks.map(r=>`<tr><td>${esc(r.process_step||r.function_or_element||"—")}</td><td>${esc(r.failure_mode)}</td><td>${esc((r.causes||[]).join("; "))}</td><td>${esc((r.effects||[]).join("; "))}</td><td>${r.severity}</td><td>${r.occurrence}</td><td>${r.detectability}</td><td><b>${r.initial_npr}</b></td><td><span>${(r.actions||[]).length} action(s)</span>${a.status==="draft"?`<button class="qri-link" type="button" data-qri-add-action="${esc(r.id)}">+ Ajouter</button>`:""}${(r.actions||[]).map(action=>`<div class="qri-action-line">${esc(action.description)} · ${esc(action.status)}${a.status==="draft"?` <button class="qri-link" type="button" data-qri-update-action="${esc(r.id)}" data-action-id="${esc(action.id)}">Modifier</button>`:""}</div>`).join("")}</td><td>${r.residual_severity??"—"}</td><td>${r.residual_occurrence??"—"}</td><td>${r.residual_detectability??"—"}</td><td>${r.residual_npr??"—"}${a.method==="amdec_developpee"&&a.status==="draft"?`<button class="qri-link" type="button" data-qri-residual="${esc(r.id)}">Réévaluer</button>`:""}</td></tr>`).join("")||'<tr><td colspan="13">Aucun risque enregistré.</td></tr>'}</tbody></table></div>
  <section class="qri-history-panel" data-qri-history-host hidden aria-live="polite"></section><div data-qri-risk-form-host></div>`;
  detail.scrollIntoView({behavior:"smooth",block:"start"});
  detail.querySelector("[data-qri-detail-close]").onclick=()=>{detail.hidden=true;};
  detail.querySelector("[data-qri-export-pdf]")?.addEventListener("click",async()=>{let reviews=[];try{reviews=await api.listReviews(a.id);}catch(error){setStatus("Historique des réexamens indisponible : rapport exporté sans cette section.","warning");}try{openAnalysisPdf({...a,reviews});if(reviews.length||!detail.querySelector("[data-qri-review-history]")?.textContent.includes("indisponible"))setStatus("Rapport prêt : choisis « Enregistrer au format PDF » dans la fenêtre d’impression.","success");}catch(error){setStatus("Export PDF impossible : "+error.message,"warning");}});
  detail.querySelector("[data-qri-history]")?.addEventListener("click",()=>loadHistory(a.id));
  detail.querySelector("[data-qri-review-form]")?.addEventListener("submit",event=>saveReview(event,a));
  loadReviews(a.id);
  detail.querySelectorAll("[data-qri-transition]").forEach(button=>button.addEventListener("click",()=>runWorkflowTransition(a,button.dataset.qriTransition,canApprove,canClose)));
  detail.querySelector("[data-qri-edit]")?.addEventListener("click",()=>{if(a.status==="draft")openEdit(a);});
  detail.querySelector("[data-qri-archive]")?.addEventListener("click",async()=>{const reason=window.prompt("Motif obligatoire de l’archivage :");if(!reason?.trim())return;try{await api.remove(a.id,reason.trim());detail.hidden=true;await load();setStatus("Analyse archivée avec justification.","success");}catch(error){setStatus("Archivage impossible : "+error.message,"warning");}});
  detail.querySelector("[data-qri-add-risk]")?.addEventListener("click",()=>renderRiskForm(a));
  detail.querySelectorAll("[data-qri-add-action]").forEach(button=>button.addEventListener("click",()=>renderActionForm(a,button.dataset.qriAddAction)));
  detail.querySelectorAll("[data-qri-update-action]").forEach(button=>button.addEventListener("click",()=>renderActionUpdateForm(a,button.dataset.qriUpdateAction,button.dataset.actionId)));
  detail.querySelectorAll("[data-qri-residual]").forEach(button=>button.addEventListener("click",()=>renderResidualForm(a,button.dataset.qriResidual)));
 }
// Charge les réexamens persistés et affiche leur date, leur auteur et leur conclusion.
  async function loadReviews(analysisId){
   const host=detail.querySelector("[data-qri-review-history]");
   if(!host)return;
   try{
    const reviews=await api.listReviews(analysisId);
    host.innerHTML='<h4>Réexamens enregistrés ('+reviews.length+')</h4>'+(reviews.length?reviews.map(review=>'<article class="qri-history-event"><header><strong>'+esc(new Date(review.reviewed_at).toLocaleDateString("fr-FR"))+'</strong><span>'+esc(review.reviewer_name||"Utilisateur")+'</span></header><p>'+esc(review.conclusion)+'</p><small>'+((review.confirmed_item_ids||[]).length)+' point(s) confirmé(s) · prochain réexamen : '+(review.next_review_at?esc(new Date(review.next_review_at).toLocaleDateString("fr-FR")):"non planifié")+'</small></article>').join(""):'<p>Aucun réexamen enregistré.</p>');
   }catch(error){host.innerHTML='<p class="qri-status-line warning">Historique des réexamens indisponible : '+esc(error.message)+'</p>';}
  }
  // Valide et enregistre les confirmations du réexamen puis actualise la fiche et son historique.
  async function saveReview(event,analysis){
   event.preventDefault();
   const form=event.currentTarget,error=form.querySelector("[data-qri-review-error]");
   const confirmedItemIds=Array.from(form.querySelectorAll('input[name="confirmedItemIds"]:checked')).map(input=>input.value);
   const data={reviewedAt:form.elements.reviewedAt.value,intervalDays:Number(form.elements.intervalDays.value),conclusion:form.elements.conclusion.value,confirmedItemIds};
   try{
    await api.createReview(analysis.id,data);
    setStatus("Réexamen enregistré et ajouté à la traçabilité.","success");
    renderDetail(await api.get(analysis.id));
   }catch(err){error.textContent=err.status===400?"Réexamen incomplet : vérifie tous les points et la conclusion.":err.message;}
  }
  // Charge et affiche l'historique d'audit paginé du dossier sans exposer les instantanés bruts.
  async function loadHistory(analysisId,{before=null,append=false}={}){
  const host=detail.querySelector("[data-qri-history-host]");
  if(!host)return;
  host.hidden=false;
  if(!append)host.innerHTML='<p class="qri-status-line">Chargement de l’historique…</p>';
  try{
   const page=await api.history(analysisId,{limit:30,before});
   const items=Array.isArray(page?.items)?page.items:[];
   const markup=items.map(event=>{
    const changes=(event.changes||[]).map(change=>'<li><b>'+esc(change.field)+'</b> : '+esc(change.before)+' → '+esc(change.after)+'</li>').join("");
    return '<article class="qri-history-event"><header><strong>'+esc(event.label)+'</strong><time>'+esc(event.createdAt?new Date(event.createdAt).toLocaleString("fr-FR"):"Date indisponible")+'</time></header><p>'+esc(event.actorName)+' · '+esc(event.entityType)+' · '+esc(event.entityId)+'</p>'+(event.reason?'<p>Justification : '+esc(event.reason)+'</p>':"")+(changes?'<ul>'+changes+'</ul>':"")+'</article>';
   }).join("");
   const existing=append?host.querySelector("[data-qri-history-list]")?.innerHTML||"": "";
   host.innerHTML='<div class="qri-section-heading"><h3>Historique de traçabilité</h3><button type="button" class="qri-link" data-qri-history-close>Fermer</button></div><div data-qri-history-list>'+existing+(markup||(!append?"<p>Aucun événement d’audit enregistré.</p>":""))+'</div>'+(page?.nextBeforeId?'<button type="button" class="qri-button qri-button-light" data-qri-history-more data-before="'+esc(page.nextBeforeId)+'">Afficher les événements précédents</button>':"");
   host.querySelector("[data-qri-history-close]")?.addEventListener("click",()=>{host.hidden=true;});
   host.querySelector("[data-qri-history-more]")?.addEventListener("click",event=>loadHistory(analysisId,{before:event.currentTarget.dataset.before,append:true}));
  }catch(error){host.innerHTML='<p class="qri-status-line warning">Impossible de charger l’historique : '+esc(error.message)+'</p>';}
 }
 // Demande confirmation puis transmet la transition de statut au serveur.
  async function runWorkflowTransition(a,nextStatus,canApprove,canClose){
  const needsComment=["approved","draft","closed"].includes(nextStatus);
  const comment=needsComment?window.prompt("Commentaire / justification obligatoire :"):window.prompt("Commentaire de transmission (facultatif) :");
  if(comment===null||(needsComment&&!comment.trim()))return;
  try{await api.transition(a.id,{status:nextStatus,comment:comment||"",canApprove,canClose});await load();await refreshAnalysis(a);setStatus("Statut de l’analyse actualisé : "+label(nextStatus)+".","success");}
  catch(error){setStatus("Transition impossible : "+error.message,"warning");}
 }
// Construit le formulaire AMDEC simple ou développée et calcule le NPR en direct.
  function renderRiskForm(a){
  const host=detail.querySelector("[data-qri-risk-form-host]");
  const developed=a.method==="amdec_developpee";
  host.innerHTML=`<form class="qri-risk-form"><h3>Ajouter un risque — ${developed?"AMDEC développée":"AMDEC simple"}</h3>
   ${developed?'<label>Étape du processus<input name="processStep"></label><label>Fonction / élément<input name="functionOrElement"></label>':""}
   <label>Mode de défaillance *<textarea name="failureMode" required></textarea></label>
   <div class="qri-form-grid"><label>Causes (une par ligne)<textarea name="causes" rows="3"></textarea></label><label>Effets (un par ligne)<textarea name="effects" rows="3"></textarea></label></div>
   ${developed?'<label>Mesures de prévention existantes<textarea name="existingPrevention"></textarea></label><label>Moyens de détection existants<textarea name="existingDetection"></textarea></label>':""}
   <div class="qri-score-grid"><label>Gravité (1–5)<input name="severity" type="number" min="1" max="5" value="1" required></label><label>Occurrence (1–5)<input name="occurrence" type="number" min="1" max="5" value="1" required></label><label>Détectabilité (1–5)<input name="detectability" type="number" min="1" max="5" value="1" required></label></div>
   ${developed?'<label>Justification gravité *<textarea name="severityRationale" required></textarea></label><label>Justification occurrence *<textarea name="occurrenceRationale" required></textarea></label><label>Justification détectabilité *<textarea name="detectabilityRationale" required></textarea></label>':""}
   <p class="qri-live-npr">NPR calculé : <strong data-qri-npr>1</strong></p><p class="qri-form-error" data-qri-risk-error></p><div class="qri-dialog-actions"><button type="button" class="qri-button qri-button-light" data-qri-risk-cancel>Annuler</button><button type="submit" class="qri-button qri-button-primary">Enregistrer le risque</button></div></form>`;
  const form=host.querySelector("form"),scores=["severity","occurrence","detectability"].map(n=>form.elements[n]);
  // Recalcule le NPR initial à chaque modification d'une cotation du formulaire.
  const calc=()=>{const n=scores.reduce((v,input)=>v*Math.min(5,Math.max(1,Number(input.value)||1)),1);form.querySelector("[data-qri-npr]").textContent=n;};
  scores.forEach(input=>input.addEventListener("input",calc));
  form.querySelector("[data-qri-risk-cancel]").onclick=()=>host.replaceChildren();
  form.addEventListener("submit",async event=>{
   event.preventDefault();const data=Object.fromEntries(new FormData(form));
   const input={...data,severity:Number(data.severity),occurrence:Number(data.occurrence),detectability:Number(data.detectability),causes:String(data.causes||"").split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean),effects:String(data.effects||"").split(String.fromCharCode(10)).map(x=>x.trim()).filter(Boolean)};
   try{await api.addRisk(a.id,input);const refreshed=await api.get(a.id);renderDetail(refreshed);setStatus("Risque enregistré.","success");}
   catch(error){form.querySelector("[data-qri-risk-error]").textContent=error.status===503?"API Q-RISKI non raccordée : le risque n'a pas été enregistré.":error.message;}
  });
 }
// Recharge une analyse depuis l'API avant de rafraîchir sa fiche affichée.
  function refreshAnalysis(a){return api.get(a.id).then(renderDetail);}
// Construit le formulaire de création d'une mesure de maîtrise.
  function renderActionForm(a,riskId){
  const host=detail.querySelector("[data-qri-risk-form-host]");
  host.innerHTML=`<form class="qri-risk-form"><h3>Nouvelle mesure de maîtrise</h3><label>Type<select name="type"><option value="elimination">Élimination</option><option value="prevention" selected>Prévention</option><option value="protection">Protection</option><option value="detection">Détection</option><option value="monitoring">Surveillance</option></select></label><label>Description *<textarea name="description" required></textarea></label><div class="qri-form-grid"><label>Responsable<input name="responsibleName"></label><label>Échéance<input name="dueDate" type="date"></label></div><p class="qri-form-error"></p><div class="qri-dialog-actions"><button type="button" class="qri-button qri-button-light" data-qri-cancel>Annuler</button><button class="qri-button qri-button-primary">Enregistrer</button></div></form>`;
  const form=host.querySelector("form");form.querySelector("[data-qri-cancel]").onclick=()=>host.replaceChildren();
  form.onsubmit=async event=>{event.preventDefault();try{await api.addAction(a.id,riskId,Object.fromEntries(new FormData(form)));await refreshAnalysis(a);setStatus("Mesure de maîtrise enregistrée.","success");}catch(error){form.querySelector(".qri-form-error").textContent=error.message;}};
 }
// Construit le formulaire de suivi, de preuve et d'efficacité d'une action.
  function renderActionUpdateForm(a,riskId,actionId){
  const host=detail.querySelector("[data-qri-risk-form-host]");
  host.innerHTML=`<form class="qri-risk-form"><h3>Suivi de la mesure de maîtrise</h3><label>Statut<select name="status"><option value="to_define">À définir</option><option value="planned">Planifiée</option><option value="in_progress">En cours</option><option value="completed">Réalisée</option><option value="verified">Vérifiée</option><option value="ineffective">Inefficace</option><option value="cancelled">Annulée</option></select></label><label>Preuve de réalisation<textarea name="completionEvidence"></textarea></label><label>Résultat de vérification d'efficacité<textarea name="effectivenessResult"></textarea></label><p class="qri-form-error"></p><div class="qri-dialog-actions"><button type="button" class="qri-button qri-button-light" data-qri-cancel>Annuler</button><button class="qri-button qri-button-primary">Enregistrer</button></div></form>`;
  const form=host.querySelector("form");form.querySelector("[data-qri-cancel]").onclick=()=>host.replaceChildren();
  form.onsubmit=async event=>{event.preventDefault();try{await api.updateAction(a.id,riskId,actionId,Object.fromEntries(new FormData(form)));await refreshAnalysis(a);setStatus("Suivi de la mesure actualisé.","success");}catch(error){form.querySelector(".qri-form-error").textContent=error.message;}};
 }
// Construit le formulaire de cotation et de justification du risque résiduel.
  function renderResidualForm(a,riskId){
  const host=detail.querySelector("[data-qri-risk-form-host]");
  host.innerHTML=`<form class="qri-risk-form"><h3>Réévaluation du risque résiduel</h3><div class="qri-score-grid"><label>Gravité résiduelle<input name="severity" type="number" min="1" max="5" value="1" required></label><label>Occurrence résiduelle<input name="occurrence" type="number" min="1" max="5" value="1" required></label><label>Détectabilité résiduelle<input name="detectability" type="number" min="1" max="5" value="1" required></label></div><label>Justification gravité *<textarea name="severityRationale" required></textarea></label><label>Justification occurrence *<textarea name="occurrenceRationale" required></textarea></label><label>Justification détectabilité *<textarea name="detectabilityRationale" required></textarea></label><label>Acceptabilité / conclusion<textarea name="acceptability"></textarea></label><p class="qri-live-npr">NPR résiduel calculé : <strong data-qri-residual-npr>1</strong></p><p class="qri-form-error"></p><div class="qri-dialog-actions"><button type="button" class="qri-button qri-button-light" data-qri-cancel>Annuler</button><button class="qri-button qri-button-primary">Enregistrer la réévaluation</button></div></form>`;
  const form=host.querySelector("form"),inputs=["severity","occurrence","detectability"].map(key=>form.elements[key]);
  // Recalcule le NPR résiduel à partir des trois cotations saisies.
  const calc=()=>form.querySelector("[data-qri-residual-npr]").textContent=inputs.reduce((n,input)=>n*Math.min(5,Math.max(1,Number(input.value)||1)),1);
  inputs.forEach(input=>input.addEventListener("input",calc));form.querySelector("[data-qri-cancel]").onclick=()=>host.replaceChildren();
  form.onsubmit=async event=>{event.preventDefault();const data=Object.fromEntries(new FormData(form));for(const key of ["severity","occurrence","detectability"])data[key]=Number(data[key]);try{await api.assessResidual(a.id,riskId,data);await refreshAnalysis(a);setStatus("Risque résiduel réévalué et enregistré.","success");}catch(error){form.querySelector(".qri-form-error").textContent=error.message==="QRI_RESIDUAL_REQUIRES_IMPLEMENTED_CONTROL"?"Au moins une mesure doit être réalisée ou vérifiée avant la réévaluation.":error.message;}};
 }
 $("[data-qri-back]").addEventListener("click",()=>root.dispatchEvent(new CustomEvent("riski:back",{bubbles:true})));
 $("[data-qri-new]").addEventListener("click",openCreate);
 root.querySelectorAll("[data-qri-close]").forEach(button=>button.addEventListener("click",closeCreate));
 $("[data-qri-refresh]").addEventListener("click",load);
 // Télécharge un export CSV du portefeuille local actuellement chargé.
 $("[data-qri-export-csv]").addEventListener("click",()=>{try{const blob=new Blob([exportRiskPortfolioCsv(analyses)],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="QUALEXA_Q-RISKI_portefeuille_"+new Date().toISOString().slice(0,10)+".csv";document.body.append(link);link.click();link.remove();URL.revokeObjectURL(url);setStatus("Export CSV préparé pour les analyses chargées localement.","success");}catch(error){setStatus("Export CSV impossible : "+error.message,"warning");}});
 [$("[data-qri-search]"),$("[data-qri-method]"),$("[data-qri-state]"),$("[data-qri-from]"),$("[data-qri-to]")].forEach(input=>input.addEventListener("input",renderRows));
 rows.addEventListener("click",async event=>{const button=event.target.closest("[data-qri-open]");if(!button)return;try{renderDetail(await api.get(button.dataset.qriOpen));}catch(error){setStatus("Impossible d'ouvrir l'analyse : "+error.message,"warning");}});
 $("[data-qri-create-form]").addEventListener("submit",async event=>{
  event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form));
  const validation=validateAnalysisInput(data);const error=$("[data-qri-create-error]");
  if(!validation.valid){error.textContent=Object.values(validation.errors).join(" ");return;}
  try{const saved=editingAnalysisId?await api.update(editingAnalysisId,data):await api.create(data);const targetId=editingAnalysisId||saved.id;editingAnalysisId=null;closeCreate();form.reset();await load();renderDetail(await api.get(targetId));}
  catch(err){error.textContent=err.status===503?"Service API Q-RISKI non raccordé : aucune analyse n'a été enregistrée.":err.message;}
 });
 load();
}
