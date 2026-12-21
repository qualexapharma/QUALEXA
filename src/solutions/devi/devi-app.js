import {DEFAULT_GOD,INVESTIGATION_TOOLS,calculateRisk,nextNumber,validateEventDeclaration} from "./devi-domain.js";
import {createDeviationDossier} from "./deviation-workflow.js";
import {assessRisk, approveRiskAssessment} from "./risk-assessment.js";
import {IMPACT_DOMAINS, IMPACT_STATUSES, assessImpact, approveImpactAssessment} from "./impact-assessment.js";
import {CONTAINMENT_TYPES, addContainmentMeasure, updateContainmentMeasure, verifyContainmentMeasure} from "./containment.js";
import {INVESTIGATION_METHODS, createInvestigation, addInvestigationEntry, updateInvestigation} from "./investigation-tools.js";
import {CAUSE_STATUSES, CAUSE_TYPES, addCause, linkCauseEvidence, updateCauseStatus, validateRcaConclusion} from "./causes.js";
import {ACTION_TYPES, createAction, updateAction} from "./actions.js";
import {buildCapaRows,getCapaStatus,recordCapaProgress,addCapaEvidence,markCapaTransferred} from "./capa-tracking.js";
import {validateRiskConfiguration} from "./aq-configuration.js";
import {EFFECTIVENESS_METHODS, createEffectivenessCheck, concludeEffectivenessCheck} from "./effectiveness.js";
import {DEVIATION_APPROVAL_SECTIONS,submitSectionApproval,decideSectionApproval,canCloseDeviation,closeDeviation,invalidateSectionApproval,isSectionApproved} from "./approvals.js";
import {buildDashboard} from "./dashboard.js";
import {buildProductIndex,getProductDeviationLots} from "../../integrations/elogbook-devi/bridge.js";
const KEY="qualexa.devi.local.v1";
const $=(s,r=document)=>r.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const DEVIATION_TYPES=Object.freeze(["Process/Produit","Documentation/Spécifications","Milieu/Environnement","Équipement/Qualification","Intrants pharmaceutiques (AC/MP)","Système informatique"]);
const DEVIATION_STATUSES=Object.freeze(["En cours","Clôturée","Annulée","Refusée"]);
const blank=()=>({events:[],incidents:[],deviations:[],products:[],grid:structuredClone(DEFAULT_GOD),audit:[]});
// Migration défensive des dossiers déjà présents dans le navigateur.
// Les versions antérieures ne contenaient pas nécessairement toutes les
// collections ajoutées progressivement au dossier de déviation.
function getDeviationStatus(deviation){
 const status=deviation?.deviationStatus;
 if(DEVIATION_STATUSES.includes(status))return status;
 if(deviation?.status==="Clôturée")return "Clôturée";
 if(deviation?.status==="Annulée")return "Annulée";
 if(deviation?.aqReview?.decision==="Déviation refusée"||deviation?.status==="Refusée AQ"||deviation?.status==="Refusée")return "Refusée";
 return "En cours";
}
function normalizeLocalDatabase(value){
 const base=blank(),source=value&&typeof value==="object"?value:{};
 const data={...base,...source};
 for(const key of ["events","incidents","deviations","audit"])if(!Array.isArray(data[key]))data[key]=[];
 data.events=data.events.map(e=>({...e,observedAt:e?.observedAt??e?.date??""}));
 data.deviations=data.deviations.map(d=>({
  ...d,
  deviationStatus:getDeviationStatus(d),
  deviationSource:String(d?.deviationSource||d?.source||""),
  type:DEVIATION_TYPES.includes(d?.type)?d.type:({"Process":"Process/Produit","Produit":"Process/Produit","Documentation":"Documentation/Spécifications","Environnement":"Milieu/Environnement","Équipements":"Équipement/Qualification","Systèmes informatiques":"Système informatique"}[d?.type]||d?.type||""),
  actions:Array.isArray(d?.actions)?d.actions:[],
  causes:Array.isArray(d?.causes)?d.causes:[],
  investigations:Array.isArray(d?.investigations)?d.investigations:[],
  containment:Array.isArray(d?.containment)?d.containment:[],
  approvals:Array.isArray(d?.approvals)?{}:(d?.approvals&&typeof d.approvals==="object"?d.approvals:{}),
  approvalHistory:d?.approvalHistory&&typeof d.approvalHistory==="object"?d.approvalHistory:{},
  history:Array.isArray(d?.history)?d.history:[],
  notes:Array.isArray(d?.notes)?d.notes:[],
  // Migration des dossiers historiques : le déclarant devient responsable par défaut.
  responsibleUserId:d?.responsibleUserId||d?.reporterId||d?.declarantId||"",
  responsibleName:d?.responsibleName||d?.reporter||""
 }));
 data.products=buildProductIndex([...data.events.map(event=>({...event,sourceType:"event"})),...data.deviations.map(deviation=>({...deviation,sourceType:"deviation"}))]);
 if(!data.grid||!data.grid.scales||!Array.isArray(data.grid.thresholds))data.grid=base.grid;
 // Migration des anciennes grilles : chaque niveau reçoit un critère intégré par défaut.
 for(const key of ["G","O","D"]){
  const defaults=base.grid.scales[key];
  data.grid.scales[key]=(Array.isArray(data.grid.scales[key])?data.grid.scales[key]:defaults).map(level=>{
   const fallback=defaults.find(item=>Number(item.value)===Number(level.value));
   return {...level,criterion:String(level.criterion||fallback?.criterion||"Critère justificatif à définir par l’administrateur AQ.")};
  });
 }
 return data;
}
let db;try{db=normalizeLocalDatabase(JSON.parse(localStorage.getItem(KEY)))}catch{db=blank()}
const syncProducts=()=>{db.products=buildProductIndex([...(db.events||[]).map(event=>({...event,sourceType:"event"})),...(db.deviations||[]).map(deviation=>({...deviation,sourceType:"deviation"}))]);};
// Identifiant du dossier ouvert : rattache les sauvegardes déclenchées depuis Détail à son historique.
let activeDeviationAuditId=null;
const save=(action,detail)=>{
 syncProducts();const at=new Date().toISOString();db.audit.push({at,action,detail,actor:currentActor()});
 // L'audit global reste intact ; cette copie contextualisée rend l'historique consultable depuis le dossier.
 if(activeDeviationAuditId){const active=db.deviations.find(item=>item.id===activeDeviationAuditId);if(active){active.history=Array.isArray(active.history)?active.history:[];active.history.push({id:crypto.randomUUID(),type:action,detail:String(detail||""),actor:currentActor(),at});}}
 localStorage.setItem(KEY,JSON.stringify(db));
};
const now=()=>new Date().toISOString().slice(0,16);
const badge=s=>'<span class="dv-badge '+(s==="Critique"?"critical":s==="Majeure"?"major":s==="Mineure"?"minor":"neutral")+'">'+esc(s)+'</span>';
const table=(heads,rows)=>rows.length?'<div class="dv-table-wrap"><table><thead><tr>'+heads.map(x=>'<th>'+x+'</th>').join("")+'</tr></thead><tbody>'+rows.join("")+'</tbody></table></div>':'<div class="dv-empty">Aucun enregistrement.</div>';
const dateLabel=value=>value?new Date(value).toLocaleString("fr-FR",{dateStyle:"short",timeStyle:"short"}):"—";
const deviationExportRows=()=>visibleDeviations().map(d=>({
 "Référence":d.number||"",
 "Date d’initiation (système)":d.createdAt||"",
 "Date d’acceptation AQ":d.aqAcceptedAt||"",
 "Désignation":d.designation||d.product||d.affectedElement||"",
 "N° de lot":d.lots||"",
 "Description de la déviation":d.description||"",
 "Quantité impactée":[d.impactedQuantity,d.impactedUnit].filter(Boolean).join(" "),
 "Causes définies":(d.causes||[]).filter(c=>c.status==="Confirmée").map(c=>c.description).join(" | ")||"À définir",
 "Type":d.type||"Non renseigné",
 "Classification finale":d.finalClassification||"À déterminer",
 "Statut":getDeviationStatus(d)
}));
const csvCell=value=>'"'+String(value??"").replace(/"/g,'""')+'"';
function exportDeviationsCSV(){
 const rows=deviationExportRows(),headers=Object.keys(rows[0]||{"Référence":"","Date d’initiation (système)":"","Date d’acceptation AQ":"","Désignation":"","N° de lot":"","Description de la déviation":"","Quantité impactée":"","Causes définies":"","Type":"","Classification finale":"","Statut":""});
 const csv="\uFEFF"+[headers.map(csvCell).join(";"),...rows.map(row=>headers.map(key=>csvCell(row[key])).join(";"))].join("\r\n");
 const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");a.href=url;a.download="QUALEXA_DEVI_suivi_deviations_"+new Date().toISOString().slice(0,10)+".csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);save("DEVIATIONS_EXPORTED_CSV",rows.length+" dossier(s)");
}
function exportDeviationsPDF(){
 const rows=deviationExportRows();if(!rows.length){alert("Aucune déviation à exporter.");return}
 const columns=[
  {key:"Référence",label:"Référence",width:8},
  {key:"Date d’initiation (système)",label:"Date d’initiation<br>(système)",width:9},
  {key:"Date d’acceptation AQ",label:"Date d’acceptation<br>AQ",width:9},
  {key:"Désignation",label:"Désignation",width:10},
  {key:"N° de lot",label:"N° de lot",width:7},
  {key:"Description de la déviation",label:"Description de la<br>déviation",width:16},
  {key:"Quantité impactée",label:"Quantité<br>impactée",width:7},
  {key:"Causes définies",label:"Causes<br>définies",width:12},
  {key:"Type",label:"Type",width:6},
  {key:"Classification finale",label:"Classification<br>finale",width:9},
  {key:"Statut",label:"Statut",width:7}
 ];
 const root=document.querySelector(".dv-app");if(!root)return;
 const chooser=document.createElement("dialog");chooser.className="dv-dialog dv-column-picker";
 chooser.innerHTML='<div class="dv-dialog-inner"><div class="dv-print-actions"><button type="button" class="dv-btn dv-btn-secondary" data-picker-close>Annuler</button><button type="button" class="dv-btn dv-btn-primary" data-picker-export>Générer le PDF</button></div><h1>Sélection des colonnes</h1><p class="dv-muted">Choisis les colonnes à inclure dans le registre PDF. Au moins une colonne doit être sélectionnée.</p><div class="dv-column-picker-actions"><button type="button" class="dv-btn dv-btn-secondary" data-picker-all>Tout sélectionner</button><button type="button" class="dv-btn dv-btn-secondary" data-picker-none>Tout désélectionner</button></div><div class="dv-column-picker-grid">'+columns.map((col,i)=>'<label><input type="checkbox" value="'+i+'" checked><span>'+esc(col.key)+'</span></label>').join("")+'</div><p class="dv-form-error" data-picker-error hidden>Sélectionne au moins une colonne.</p></div>';
 root.append(chooser);chooser.showModal();
 const checks=()=>Array.from(chooser.querySelectorAll('.dv-column-picker-grid input:checked')).map(input=>columns[Number(input.value)]);
 chooser.querySelector("[data-picker-close]").onclick=()=>chooser.close();
 chooser.querySelector("[data-picker-all]").onclick=()=>chooser.querySelectorAll('input[type="checkbox"]').forEach(input=>input.checked=true);
 chooser.querySelector("[data-picker-none]").onclick=()=>chooser.querySelectorAll('input[type="checkbox"]').forEach(input=>input.checked=false);
 chooser.querySelector("[data-picker-export]").onclick=()=>{
  const selected=checks(),error=chooser.querySelector("[data-picker-error]");
  if(!selected.length){error.hidden=false;return}
  chooser.close();
  const total=selected.reduce((sum,col)=>sum+col.width,0);
  const colgroup="<colgroup>"+selected.map(col=>'<col style="width:'+((col.width/total)*100).toFixed(2)+'%">').join("")+"</colgroup>";
  const headerHtml=selected.map(col=>"<th>"+col.label+"</th>").join("");
  const body=rows.map(row=>"<tr>"+selected.map(col=>"<td>"+esc(row[col.key])+"</td>").join("")+"</tr>").join("");
  const tableHtml='<div class="dv-table-wrap dv-deviation-register-print-wrap"><table class="dv-print-table dv-deviation-register-print">'+colgroup+'<thead><tr>'+headerHtml+'</tr></thead><tbody>'+body+'</tbody></table></div>';
  openPrintDialog(root,{title:"QUALEXA DEVI — Registre de suivi des déviations",subtitle:"Extraction générée le "+new Date().toLocaleString("fr-FR")+" · "+rows.length+" dossier(s) · "+selected.length+" colonne(s)",tableHtml});
  save("DEVIATIONS_EXPORTED_PDF",rows.length+" dossier(s), "+selected.length+" colonne(s)");
 };
 chooser.onclose=()=>chooser.remove();
}

const card=(title,content)=>'<section class="dv-card"><h2>'+title+'</h2>'+content+'</section>';
function openPrintDialog(root,{title,subtitle,tableHtml}){
 const dialog=document.createElement("dialog");dialog.className="dv-dialog dv-print-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><div class="dv-print-actions"><button type="button" class="dv-btn dv-btn-secondary" data-print-close>Fermer</button><button type="button" class="dv-btn dv-btn-primary" data-print-now>Imprimer / Enregistrer en PDF</button></div><h1>'+esc(title)+'</h1><p class="dv-muted">'+esc(subtitle)+'</p>'+tableHtml+'</div>';
 root.append(dialog);dialog.showModal();dialog.querySelector("[data-print-close]").onclick=()=>dialog.close();dialog.querySelector("[data-print-now]").onclick=()=>window.print();dialog.onclose=()=>dialog.remove();return dialog;
}
function deviationReportPDF(d,root){
 const td=value=>'<td>'+esc(value||"—")+'</td>';
 const tr=(label,value)=>'<tr><th>'+esc(label)+'</th>'+td(value)+'</tr>';
 const section=(title,body)=>'<section class="dv-report-section"><h2>'+esc(title)+'</h2>'+body+'</section>';
 const simpleTable=rows=>'<table class="dv-report-table"><tbody>'+rows.join("")+'</tbody></table>';
 const list=items=>items.length?'<ul>'+items.map(x=>'<li>'+x+'</li>').join("")+'</ul>':'<p class="dv-report-empty">Aucune donnée renseignée.</p>';
 const risk=d.riskAssessment||d.risk||{};
 const riskRows=[
  tr("Gravité G",risk.G!==undefined?risk.G+" — "+(risk.labels?.G||risk.gridSnapshot?.scales?.G?.find(x=>Number(x.value)===Number(risk.G))?.label||""):"—"),
  tr("Occurrence O",risk.O!==undefined?risk.O+" — "+(risk.labels?.O||risk.gridSnapshot?.scales?.O?.find(x=>Number(x.value)===Number(risk.O))?.label||""):"—"),
  tr("Détectabilité D",risk.D!==undefined?risk.D+" — "+(risk.labels?.D||risk.gridSnapshot?.scales?.D?.find(x=>Number(x.value)===Number(risk.D))?.label||""):"—"),
  tr("NPR",risk.npr??"—"),tr("Classe calculée",risk.severity||d.finalClassification||"—"),
  tr("Évaluateur",risk.assessedBy||"—"),tr("Validation AQ",risk.validation?.validatedBy||"Non validée"),
  tr("Commentaire AQ",risk.validation?.comment||d.finalClassificationRationale||"—")
 ];
 const identity=simpleTable([
  tr("Référence",d.number),tr("Statut",getDeviationStatus(d)),tr("Type / catégorie",d.type),
  tr("Produit / désignation",d.designation||d.product||d.affectedElement),tr("N° de lot",d.lots),
  tr("Date et heure de détection",dateLabel(d.observedAt)),tr("Date d’initiation système",dateLabel(d.createdAt)),
  tr("Date d’acceptation AQ",dateLabel(d.aqAcceptedAt)),tr("Déclarant",d.reporter),
  tr("Source",d.source),tr("Étape du processus",d.processStep)
 ]);
 const facts=simpleTable([
  tr("Description de la déviation",d.description),tr("Situation attendue",d.expectedSituation),
  tr("Situation observée",d.observedSituation),tr("Nature de la déviation",d.deviationNature),
  tr("Référence exigence / procédure",d.requirementReference),tr("Mesures immédiates déclarées",d.immediateMeasures),
  tr("Impact potentiel déclaré",d.potentialImpact),tr("Élément concerné",d.affectedElement),
  tr("Quantité impactée",[d.impactedQuantity,d.impactedUnit].filter(Boolean).join(" "))
 ]);
 const containment=list((d.containment||[]).map((x,i)=>'<b>'+esc("Action "+(i+1)+" · "+(x.type||""))+'</b> — '+esc(x.description)+' · Responsable : '+esc(x.owner)+' · Échéance : '+esc(x.dueDate)+' · Statut : '+esc(x.status)+(x.completionComment?' · Exécution : '+esc(x.completionComment):"")+(x.verification?' · Vérification AQ : '+esc(x.verification.decision)+' — '+esc(x.verification.comment):"")));
 const impactRows=IMPACT_DOMAINS.map(domain=>{const x=d.impactAssessment?.domains?.[domain.id]||{};return tr(domain.label,(x.status||"À déterminer")+(x.comment?" — "+x.comment:""))});
 const investigations=list((d.investigations||[]).map((inv,i)=>{
  const method=INVESTIGATION_METHODS.find(m=>m.id===inv.methodId);
  const entries=(inv.entries||[]).map(e=>'<li><b>'+esc(e.group||e.dimension||e.date||("Pourquoi "+(e.depth||"")))+'</b> — '+esc(e.content)+(e.rootCause?" <strong>(cause racine marquée)</strong>":"")+(e.status?" · Statut : "+esc(e.status):"")+'</li>').join("");
  return '<li><h3>'+esc(method?.label||inv.methodId||"Investigation")+" · "+esc(inv.number||("INV-"+(i+1)))+'</h3><p><b>Problème :</b> '+esc(inv.problem||d.description)+'</p><ul>'+(entries||'<li>Aucun élément enregistré.</li>')+'</ul><p><b>Conclusion :</b> '+esc(inv.conclusion||"Non renseignée")+' · <b>Statut :</b> '+esc(inv.status||"En cours")+'</p></li>';
 }));
 const causes=list((d.causes||[]).map(c=>'<b>'+esc(c.type||"Cause")+'</b> — '+esc(c.description)+' · Statut : '+esc(c.status||"À examiner")+(c.rationale?" · Justification : "+esc(c.rationale):"")));
 const actions=list((d.actions||[]).map(a=>'<b>'+esc(a.number||"Action")+' · '+esc(a.type)+'</b> — '+esc(a.description)+' · Responsable : '+esc(a.owner)+' · Échéance : '+esc(a.dueDate)+' · Statut : '+esc(a.status)+' · Avancement : '+Number(a.progress||0)+' %'+(a.deliverable?' · Livrable : '+esc(a.deliverable):"")+(a.execution?.comment?' · Compte rendu : '+esc(a.execution.comment):"")));
 const effectiveness=list((d.actions||[]).filter(a=>a.effectiveness).map(a=>'<b>'+esc(a.number||"Action")+'</b> — '+esc(a.effectiveness.method||"Méthode non renseignée")+' · Critères : '+esc(a.effectiveness.criteria)+' · Conclusion : '+esc(a.effectiveness.conclusion?.decision||"En attente")+' · '+esc(a.effectiveness.conclusion?.comment||"")));
 const approvals=list(Object.entries(d.approvals||{}).map(([key,value])=>'<b>'+esc(approvalLabels[key]||key)+'</b> — '+esc(value.status||"Non soumis")+' · Soumis par : '+esc(value.submittedBy||"—")+' · Décision : '+esc(value.decision?.decision||"En attente")+' · Approbateur : '+esc(value.decision?.by||"—")+' · Commentaire : '+esc(value.decision?.comment||"—")));
 const approvalEvents=Object.values(d.approvalHistory||{}).flatMap(value=>Array.isArray(value)?value:[]);
 const history=list([...(d.history||[]),...approvalEvents.map(h=>({at:h.at||h.submittedAt,action:"Approbation AQ",actor:h.decision?.by||h.submittedBy,details:(h.label||h.sectionKey||"Rubrique")+" — "+(h.status||"Soumise")+(h.rationale?" · "+h.rationale:"")+(h.decision?.comment?" · "+h.decision.comment:"")}))].sort((a,b)=>String(a.at||"").localeCompare(String(b.at||""))).map(h=>'<b>'+esc(dateLabel(h.at))+'</b> — '+esc(h.action||h.event||"Événement")+' · '+esc(h.actor||h.by||"—")+' · '+esc(h.details||h.comment||"")));

 const attachments=list((d.attachments||[]).map(a=>'<b>'+esc(a.name||"Pièce jointe")+'</b> · '+esc(a.type||"Type non renseigné")+' · '+esc(a.size||"Taille non renseignée")));
 const html='<article class="dv-report dv-deviation-report"><header class="dv-report-header"><span>QUALEXA · DEVI</span><h1>RAPPORT DE DÉVIATION</h1><h2>'+esc(d.number)+'</h2><p>Émis le '+esc(new Date().toLocaleString("fr-FR"))+'</p></header>'+section("1. Identification du dossier",identity)+section("2. Description et circonstances",facts)+section("3. Évaluation du risque G × O × D",simpleTable(riskRows))+section("4. Actions immédiates / confinement",containment)+section("5. Évaluation d’impact",simpleTable(impactRows)+'<p><b>Conclusion AQ :</b> '+esc(d.impactAssessment?.rationale||"Non renseignée")+'</p>')+section("6. Investigation et analyse des causes",investigations)+section("7. Causes retenues et conclusion RCA",causes+'<p><b>Conclusion RCA :</b> '+esc(d.rcaConclusion?.conclusion||"Non renseignée")+'</p>')+section("8. Plan d’actions",actions)+section("9. Vérification de l’efficacité",effectiveness)+section("10. Approbations AQ et clôture",approvals+'<p><b>Clôture :</b> '+esc(d.closure?.closedAt?dateLabel(d.closure.closedAt):d.status==="Clôturée"?dateLabel(d.closedAt):"Non clôturée")+' · <b>Motif :</b> '+esc(d.closure?.comment||d.closure?.rationale||"—")+'</p>')+section("11. Pièces justificatives",attachments)+section("12. Historique du dossier",history)+'<footer class="dv-report-footer">Document généré à partir des données actuellement enregistrées dans QUALEXA DEVI. Les pièces jointes sont listées par leurs métadonnées ; leur contenu binaire n’est pas incorporé à ce rapport. Vérifier les données et les approbations avant toute utilisation contrôlée.</footer></article>';
 openPrintDialog(root,{title:"Rapport de déviation — "+d.number,subtitle:"Dossier complet · Généré le "+new Date().toLocaleString("fr-FR"),tableHtml:html});
 save("DEVIATION_REPORT_PDF_REQUESTED",d.number);
}
// Centralise la création des dossiers afin que toutes les voies de qualification
// produisent la même structure métier et conservent le lien avec l’événement source.
// Référence indépendante par entreprise et par année : chaque entreprise a sa propre séquence.
function nextCompanyDeviationNumber(companyId){
 const company=String(companyId||"").trim();
 if(!company)throw new Error("Impossible de créer une déviation sans entreprise associée.");
 // Empreinte stable de l'identifiant CORE : évite les collisions entre entreprises
 // même lorsque leurs noms ou leurs identifiants ont des suffixes proches.
 let hash=2166136261;
 for(let index=0;index<company.length;index++){hash^=company.charCodeAt(index);hash=Math.imul(hash,16777619)}
 const code="E"+(hash>>>0).toString(16).toUpperCase().padStart(8,"0");
 const year=new Date().getFullYear(),prefix="DEV-"+year+"-"+code+"-";
 const sequences=db.deviations.filter(item=>String(item.companyId||"")===company&&String(item.number||"").startsWith(prefix)).map(item=>Number(String(item.number).slice(prefix.length))).filter(Number.isFinite);
 return prefix+String((sequences.length?Math.max(...sequences):0)+1).padStart(4,"0");
}
function makeDev(e){
 const companyId=e.companyId||e.company_id||"";
 const dossier=createDeviationDossier(e,{
  id:crypto.randomUUID(),
  number:nextCompanyDeviationNumber(companyId),
  createdAt:new Date().toISOString(),
  origin:e.orientation==="incident"?"Requalification AQ d'un incident":"Déclaration directe"
 });
 dossier.type=DEVIATION_TYPES.includes(dossier.type)?dossier.type:({"Process":"Process/Produit","Produit":"Process/Produit","Documentation":"Documentation/Spécifications","Environnement":"Milieu/Environnement","Équipements":"Équipement/Qualification","Systèmes informatiques":"Système informatique"}[dossier.type]||dossier.type||"");
 dossier.deviationStatus="En cours";
 // La source métier est conservée explicitement dans le dossier de déviation.
 dossier.deviationSource=String(e.deviationSource||e.source||"Constat");
 // À la création, le déclarant initial est aussi le responsable du dossier.
 dossier.declarantId=e.reporterId||"";dossier.declarantName=e.reporter||"";
 dossier.reporterId=dossier.reporterId||e.reporterId||"";dossier.reporter=dossier.reporter||e.reporter||"";
 dossier.responsibleUserId=e.reporterId||"";dossier.responsibleName=e.reporter||"";
 dossier.history=Array.isArray(dossier.history)?dossier.history:[];
 dossier.notes=Array.isArray(dossier.notes)?dossier.notes:[];
 dossier.history.push({id:crypto.randomUUID(),type:"DEVIATION_CREATED",detail:"Déviation créée ; responsable initial : "+(dossier.responsibleName||"à désigner"),actor:e.reporter||"Déclarant",at:dossier.createdAt||new Date().toISOString()});
 return dossier;
}

const WORKSPACE_KEY="qualexa.devi.investigation-workspaces.v1";
const loadInvestigationWorkspaces=()=>{try{const x=JSON.parse(localStorage.getItem(WORKSPACE_KEY)||"[]");return Array.isArray(x)?x:[]}catch{return []}};
let investigationWorkspaces=loadInvestigationWorkspaces();
const saveInvestigationWorkspaces=()=>localStorage.setItem(WORKSPACE_KEY,JSON.stringify(investigationWorkspaces));
function workspaceSvg(workspace){
 const entries=workspace.entries||[],method=INVESTIGATION_METHODS.find(x=>x.id===workspace.methodId),deviationNumber=workspace.deviationNumber||"N° de déviation non renseigné";
 if(method?.kind==="category"){
  const groups=method.groups||[];
  const renderCause=(item,level=0)=>'<div class="dv-ishikawa-cause-node" style="margin-left:'+Math.min(level,5)*14+'px"><button type="button" class="dv-ishikawa-cause" data-ws-select-cause="'+esc(item.id)+'" title="Sélectionner cette cause pour ajouter une sous-cause">'+esc(item.content)+'</button><div class="dv-ishikawa-node-actions"><button type="button" class="dv-btn dv-btn-small" data-ws-edit="'+esc(item.id)+'">Modifier</button><button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-ws-delete="'+esc(item.id)+'">Supprimer</button></div>'+(entries.filter(child=>child.parentId===item.id).map(child=>renderCause(child,level+1)).join(""))+'</div>';
  const cards=groups.map((group,i)=>{
   const causes=entries.filter(e=>e.group===group&&!e.parentId);
   const count=entries.filter(e=>e.group===group).length;
   return '<section class="dv-ishikawa-family '+(i<3?'upper':'lower')+'"><header><span class="dv-ishikawa-index">'+String(i+1).padStart(2,"0")+'</span><div><b>'+esc(group)+'</b><small>'+count+' cause(s) / sous-cause(s)</small></div></header><div class="dv-ishikawa-causes">'+(causes.length?causes.map(e=>renderCause(e)).join(""):'<p class="dv-ishikawa-empty">Aucune cause renseignée</p>')+'</div><button type="button" class="dv-btn dv-btn-small dv-ishikawa-add" data-ws-add-group="'+esc(group)+'">＋ Ajouter une cause</button></section>';
  }).join("");
  return '<div class="dv-ishikawa-interactive"><div class="dv-ishikawa-effect"><span>N° DE DÉVIATION</span><b>'+esc(deviationNumber)+'</b></div><div class="dv-ishikawa-spine" aria-hidden="true"><span></span></div><div class="dv-ishikawa-families">'+cards+'</div><p class="dv-ishikawa-hint">Choisis une famille pour ajouter une cause principale. Sélectionne une cause existante pour lui rattacher une sous-cause.</p></div>';
 }
 if(method?.kind==="why"){
  const NW=150,CG=46,RG=22,HEAD=36,COL=["#22d3ee","#38bdf8","#818cf8","#a78bfa","#e879f9","#fb7185"];
  const root={id:"problem",content:deviationNumber,parentId:null,depth:0};
  const nodes=[root,...entries],byId=new Map(nodes.map(n=>[n.id,n]));
  const children=id=>entries.filter(e=>(e.parentId||"problem")===id);
  const positions=new Map();let cursor=HEAD+RG;
  const place=(node,depth)=>{
   const kids=children(node.id);
   if(!kids.length){const y=cursor+45;positions.set(node.id,{x:12+depth*(NW+CG),y,depth});cursor+=90+RG;return y}
   const ys=kids.map(child=>place(child,Math.min(5,depth+1)));
   const y=(ys[0]+ys[ys.length-1])/2;positions.set(node.id,{x:12+depth*(NW+CG),y,depth});return y;
  };
  place(root,0);
  entries.forEach(e=>{const p=byId.get(e.parentId)||root;if(!positions.has(e.id))place(e,Math.min(5,(positions.get(p.id)?.depth||0)+1))});
  const maxDepth=Math.min(5,Math.max(0,...[...positions.values()].map(p=>p.depth)));
  const W=24+(maxDepth+1)*(NW+CG)-CG,H=Math.max(150,cursor+18),selected=workspace.selectedId||"problem";
  const lines=text=>{const words=String(text||"").split(/\s+/),out=[];let line="";for(const word of words){const next=(line+" "+word).trim();if(next.length>18&&line){out.push(line);line=word}else line=next}if(line)out.push(line);return out.slice(0,4).map(x=>x.length>19?x.slice(0,18)+"…":x)};
  let svg='<svg class="dv-why-svg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="Arbre interactif des cinq pourquoi pour la déviation '+esc(deviationNumber)+'">';
  for(let depth=0;depth<=5;depth++)if(depth<=maxDepth)svg+='<text class="dv-why-heading" x="'+(12+depth*(NW+CG)+NW/2)+'" y="17" text-anchor="middle" fill="'+COL[depth]+'">'+(depth?"POURQUOI "+depth:"N° DÉVIATION")+'</text><line x1="'+(12+depth*(NW+CG))+'" y1="24" x2="'+(12+depth*(NW+CG)+NW)+'" y2="24" stroke="'+COL[depth]+'" stroke-width="1.5"/>';
  entries.forEach(e=>{const p=positions.get(e.parentId||"problem"),q=positions.get(e.id);if(!p||!q)return;const x1=p.x+NW,x2=q.x,mid=(x2-x1)/2;svg+='<path class="dv-why-connector" stroke="'+COL[q.depth]+'" d="M'+x1+' '+p.y+' C'+(x1+mid)+' '+p.y+' '+(x2-mid)+' '+q.y+' '+x2+' '+q.y+'"/>'});
  nodes.forEach(n=>{
   const p=positions.get(n.id);if(!p)return;const depth=p.depth,col=n.rootCause?"#fb7185":COL[depth],isSelected=selected===n.id,txt=lines(n.content||deviationNumber);
   const height=Math.max(58,txt.length*16+30),top=p.y-height/2;
   svg+='<g class="dv-why-node" data-ws-select="'+esc(n.id)+'" tabindex="0" role="button" aria-label="Sélectionner '+esc(n.id==="problem"?"la déviation "+deviationNumber:n.content)+'"><rect x="'+p.x+'" y="'+top+'" width="'+NW+'" height="'+height+'" rx="10" fill="#0a1020" stroke="'+col+'" stroke-width="'+(isSelected?3:1.3)+'"/><rect x="'+p.x+'" y="'+top+'" width="'+NW+'" height="'+height+'" rx="10" fill="'+col+'" fill-opacity="'+(isSelected?".17":".06")+'"/>'+txt.map((line,i)=>'<text class="dv-why-text" x="'+(p.x+10)+'" y="'+(top+19+i*16)+'">'+esc(line)+'</text>').join("")+'<text class="dv-why-level" x="'+(p.x+10)+'" y="'+(top+height-8)+'">'+(n.rootCause?"◆ CAUSE RACINE":depth?"POURQUOI "+depth:"N° DÉVIATION")+'</text></g>';
  });
  return '<div class="dv-why-board"><div class="dv-why-toolbar"><span>◈ ANALYSE CAUSALE · 5 POURQUOI MAXIMUM</span><span>'+esc(deviationNumber)+' · '+entries.length+' réponse(s)</span></div><div class="dv-why-scroll">'+svg+'</div><p class="dv-why-help">Clique sur un nœud pour le sélectionner comme parent du prochain « Pourquoi ». Les branches multiples sont autorisées.</p></div>';
 }
 if(method?.id==="brainstorming"){
  const ideas=entries.map((e,i)=>'<article class="dv-brainstorm-card"><div class="dv-brainstorm-card-head"><span class="dv-brainstorm-number">IDÉE '+String(i+1).padStart(2,"0")+'</span><span class="dv-brainstorm-status '+(e.status==="Retenue"?"kept":e.status==="Écartée"?"discarded":"pending")+'">'+esc(e.status||"À examiner")+'</span></div><p>'+esc(e.content)+'</p><div class="dv-brainstorm-meta">'+esc(e.category||"Sans catégorie")+' · '+esc(e.createdBy||"")+'</div><div class="dv-brainstorm-actions"><button type="button" class="dv-btn dv-btn-small" data-ws-edit="'+esc(e.id)+'">Modifier</button><button type="button" class="dv-btn dv-btn-small" data-brain-vote="'+esc(e.id)+'">＋ Vote · '+Number(e.votes||0)+'</button><button type="button" class="dv-btn dv-btn-small" data-brain-status="'+esc(e.id)+'">Changer le statut</button><button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-ws-delete="'+esc(e.id)+'">Supprimer</button></div></article>').join("");
  return '<div class="dv-brainstorm-board"><div class="dv-brainstorm-summary"><b>'+entries.length+'</b><span>idée(s) recueillie(s)</span><small>Déviation : '+esc(deviationNumber)+' · Phase de divergence : aucune idée ne devient automatiquement une cause confirmée.</small></div><div class="dv-brainstorm-grid">'+(ideas||'<p class="dv-empty">Aucune idée pour le moment. Lance la collecte avec l’équipe.</p>')+'</div></div>';
 }
 return '<div class="dv-workspace-list">'+entries.map(e=>'<article><b>'+esc(e.dimension||e.date||"Élément")+'</b><p>'+esc(e.content)+'</p></article>').join("")+'</div>';
}
function investigationWorkspacePage(host){
 const methods=INVESTIGATION_METHODS.map(m=>'<option value="'+m.id+'">'+esc(m.label)+'</option>').join("");
 const deviations=visibleDeviations().filter(d=>getDeviationStatus(d)==="En cours");
 const deviationOptions='<option value="">Sélectionner une déviation…</option>'+deviations.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.number+" — "+(d.designation||d.description||"").slice(0,55))+'</option>').join("");
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">ATELIER D’INVESTIGATION</span><h2>Créer un espace interactif d’investigation</h2><p>Choisis une déviation et une méthode, puis construis l’analyse dans son espace interactif avant de la rattacher à une investigation existante.</p></div></div><section class="dv-card dv-workspace-create"><div class="dv-form-grid"><label>Méthode d’investigation<select id="dv-ws-method">'+methods+'</select></label><label>N° de déviation<select id="dv-ws-deviation-create">'+deviationOptions+'</select></label></div><button type="button" class="dv-btn dv-btn-primary" id="dv-ws-create">＋ Ouvrir l’espace de travail</button><p class="dv-form-feedback" id="dv-ws-create-feedback" role="status" aria-live="polite"></p></section><div id="dv-ws-editor" class="dv-workspace-editor"></div><section class="dv-card"><h3>Espaces de travail enregistrés</h3><div id="dv-ws-saved-list">'+(visibleInvestigationWorkspaces().length?visibleInvestigationWorkspaces().map(w=>'<button type="button" class="dv-btn dv-btn-secondary" data-ws-open="'+esc(w.id)+'">'+esc(w.deviationNumber||"Déviation non liée")+' · '+esc(w.title)+' · '+esc(w.status||"Brouillon")+'</button>').join(" "):'<p class="dv-empty">Aucun espace créé.</p>')+'</div></section>';
 const editor=$("#dv-ws-editor",host);
 const drawWorkspace=w=>{
  const method=INVESTIGATION_METHODS.find(m=>m.id===w.methodId),isWhy=method?.kind==="why",isFish=method?.kind==="category",isBrain=method?.id==="brainstorming";
  const selectedParent=w.selectedId||"problem";
  const parentOptions=(isWhy?w.entries.filter(e=>(e.depth||1)<5):[]).map(e=>'<option value="'+esc(e.id)+'" '+(selectedParent===e.id?"selected":"")+'>'+("Pourquoi "+(e.depth||1)+" · "+esc(e.content.slice(0,55)))+'</option>').join("");
  const fishParentOptions=isFish?w.entries.filter(e=>e.group===w.selectedGroup).map(e=>'<option value="'+esc(e.id)+'" '+(w.selectedId===e.id?"selected":"")+'>'+esc(e.content.slice(0,70))+'</option>').join(""):"";
  const groupOptions=(method?.groups||[]).map(g=>'<option value="'+esc(g)+'" '+(w.selectedGroup===g?"selected":"")+'>'+esc(g)+'</option>').join("");
  const brainCategories=["Process","Produit","Équipement","Matière","Méthode","Main-d’œuvre","Environnement","Organisation","Autre"].map(x=>'<option>'+x+'</option>').join("");
  const inputMarkup=isFish?'<label>Famille 6M<select name="group">'+groupOptions+'</select></label><label>Cause parente<select name="parentId"><option value="">Cause principale</option>'+fishParentOptions+'</select></label>':isBrain?'<label>Catégorie (facultatif)<select name="category"><option value="">Sans catégorie</option>'+brainCategories+'</select></label>':isWhy?'<label>Parent du prochain pourquoi<select name="parentId" data-ws-parent><option value="problem" '+(selectedParent==="problem"?"selected":"")+'>N° de déviation · '+esc(w.deviationNumber||"")+'</option>'+parentOptions+'</select></label>':"";
  const inputLabel=isWhy?"Réponse au pourquoi":isBrain?"Nouvelle idée à examiner":"Cause / élément à examiner";
  const inputPlaceholder=isWhy?"Parce que…":isBrain?"Proposer une idée sans la juger…":"Saisir une hypothèse vérifiable";
  const entriesMarkup=w.entries.map((e,i)=>'<article><span><b>'+esc(isWhy?("Pourquoi "+(e.depth||1)):isBrain?("Idée "+(i+1)+" · "+(e.category||"Sans catégorie")):(e.group||"Élément"))+'</b><p>'+esc(e.content)+'</p>'+(isBrain?'<small>'+esc(e.status||"À examiner")+' · '+Number(e.votes||0)+' vote(s)</small>':"")+'</span><div><button type="button" class="dv-btn dv-btn-small" data-ws-edit="'+esc(e.id)+'">Modifier</button> <button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-ws-delete="'+esc(e.id)+'">Supprimer</button> '+(isWhy?'<button type="button" class="dv-btn dv-btn-small" data-ws-root="'+esc(e.id)+'">'+(e.rootCause?"Retirer cause racine":"Marquer cause racine")+'</button>':"")+'</div></article>').join("");
  const linkedDeviation=db.deviations.find(d=>d.id===w.deviationId&&canAccessDeviationRecord(d));
  const deviationLabel=linkedDeviation?.number||w.deviationNumber||"Déviation non liée";
  const legacyLinkMarkup=!linkedDeviation?'<label>Associer cette ancienne zone à un N° de déviation<select id="dv-ws-link-deviation"><option value="">Sélectionner une déviation…</option>'+deviations.map(d=>'<option value="'+esc(d.id)+'">'+esc(d.number+" — "+(d.designation||d.description||"").slice(0,55))+'</option>').join("")+'</select></label>':"";
  const targetOptions='<option value="">Sélectionner une investigation…</option>'+(linkedDeviation?.investigations||[]).map((inv,i)=>'<option value="'+i+'">'+esc(inv.number||("INV-"+String(i+1).padStart(2,"0")))+" — "+esc(INVESTIGATION_METHODS.find(m=>m.id===inv.methodId)?.label||inv.methodId)+'</option>').join("");
  editor.innerHTML='<section class="dv-card dv-workspace-active" data-ws-id="'+esc(w.id)+'"><div class="dv-title"><div><span class="dv-kicker">'+esc(method?.label||w.methodId)+'</span><h3>'+esc(w.title)+'</h3><p><b>N° de déviation :</b> '+esc(deviationLabel)+'</p><p>'+esc(linkedDeviation?.description||"")+'</p>'+legacyLinkMarkup+'</div><span class="dv-tag">'+esc(w.status||"Brouillon")+'</span></div><div class="dv-workspace-canvas">' + workspaceSvg(w) + '</div>'+(isWhy?'<div class="dv-why-actions"><button type="button" class="dv-btn dv-btn-secondary" data-ws-demo>Charger un exemple</button><button type="button" class="dv-btn dv-btn-secondary" data-ws-clear>Vider le diagramme</button></div>':"")+'<form id="dv-ws-entry-form" class="dv-form"><div class="dv-form-grid">'+inputMarkup+'<label class="dv-span-2">'+inputLabel+'<input name="content" maxlength="180" required placeholder="'+inputPlaceholder+'"></label></div><button class="dv-btn dv-btn-primary" type="submit">＋ '+(isBrain?"Ajouter l’idée":isWhy?"Ajouter le pourquoi":"Ajouter au diagramme")+'</button></form><div class="dv-workspace-entry-list">'+entriesMarkup+'</div>'+(isWhy?'<div class="dv-muted">La profondeur est limitée à cinq niveaux. Sélectionne un nœud dans le diagramme pour choisir le parent de la prochaine réponse. Tu peux créer plusieurs branches et marquer une cause racine.</div>':isBrain?'<div class="dv-muted">Règle de séance : recueillir les idées sans jugement, puis les classer. Les votes servent à prioriser la vérification et ne constituent pas une preuve.</div>':isFish?'<div class="dv-muted">Les causes peuvent être développées en sous-causes dans chaque famille 6M. Une hypothèse reste à vérifier tant qu’elle n’est pas étayée.</div>':"")+'<hr><h4>Rattacher cet espace à une investigation</h4><div class="dv-form-grid"><label>N° de déviation sélectionné<input value="'+esc(deviationLabel)+'" disabled></label><label>Investigation existante<select id="dv-ws-target" '+(linkedDeviation?"":"disabled")+'>'+targetOptions+'</select></label></div><button type="button" class="dv-btn dv-btn-primary" id="dv-ws-assign" disabled>Attribuer l’analyse à l’investigation</button><p class="dv-form-feedback" id="dv-ws-feedback" role="status" aria-live="polite"></p></section>';
  const form=$("#dv-ws-entry-form",editor),canvas=editor.querySelector(".dv-workspace-canvas");
  const refresh=()=>{w.updatedAt=new Date().toISOString();saveInvestigationWorkspaces();drawWorkspace(w)};
  editor.onclick=ev=>{
   if(ev.target.closest("[data-ws-clear]")){
    w.entries=[];w.selectedId="problem";refresh();return;
   }
   if(ev.target.closest("[data-ws-demo]")){
    const make=(content,parentId,depth,rootCause=false)=>({id:crypto.randomUUID(),content,parentId,depth,rootCause,createdBy:currentActor(),createdAt:new Date().toISOString()});
    const chain=["Le fusible a grillé","Le moteur était en surcharge","Le roulement était grippé","Le graissage n’était pas fait","Aucun plan de maintenance préventive"];
    let parentId=null;w.entries=[];
    chain.forEach((content,index)=>{const item=make(content,parentId,index+1,index===chain.length-1);w.entries.push(item);parentId=item.id});
    const branch=make("Une alarme de surcharge a été ignorée",null,1);w.entries.push(branch);
    w.entries.push(make("Les alarmes précédentes étaient trop fréquentes",branch.id,2));
    w.selectedId=parentId;refresh();
   }
  };
  form.querySelector("[name=group]")?.addEventListener("change",ev=>{w.selectedGroup=ev.target.value;w.selectedId="";drawWorkspace(w)});
  canvas?.addEventListener("click",ev=>{
   const add=ev.target.closest("[data-ws-add-group]");
   if(add){w.selectedGroup=add.dataset.wsAddGroup;w.selectedId="";drawWorkspace(w);editor.querySelector('#dv-ws-entry-form [name="content"]')?.focus();return}
   const fishNode=ev.target.closest("[data-ws-select-cause]");
   if(fishNode&&isFish){const item=w.entries.find(e=>e.id===fishNode.dataset.wsSelectCause);if(item){w.selectedGroup=item.group;w.selectedId=item.id;drawWorkspace(w);editor.querySelector('#dv-ws-entry-form [name="content"]')?.focus()}return}
   const node=ev.target.closest("[data-ws-select]");
   if(node&&isWhy){w.selectedId=node.dataset.wsSelect;drawWorkspace(w);editor.querySelector('#dv-ws-entry-form [name="content"]')?.focus();return}
   const vote=ev.target.closest("[data-brain-vote]"),status=ev.target.closest("[data-brain-status]");
   if(vote){const item=w.entries.find(e=>e.id===vote.dataset.brainVote);if(item){item.votes=Number(item.votes||0)+1;refresh()}return}
   if(status){const item=w.entries.find(e=>e.id===status.dataset.brainStatus);if(item){const states=["À examiner","Retenue","Écartée"];item.status=states[(states.indexOf(item.status)+1)%states.length];refresh()}return}
   const edit=ev.target.closest("[data-ws-edit]");
   if(edit){const item=w.entries.find(e=>e.id===edit.dataset.wsEdit);if(!item)return;const value=prompt("Modifier cet élément :",item.content);if(value===null||!value.trim())return;item.content=value.trim();refresh()}
   const del=ev.target.closest("[data-ws-delete]");
   if(del){const item=w.entries.find(e=>e.id===del.dataset.wsDelete);if(!item)return;if(w.entries.some(e=>e.parentId===item.id)){alert("Supprime d’abord les sous-causes rattachées à cet élément.");return}w.entries=w.entries.filter(e=>e.id!==item.id);if(w.selectedId===item.id)w.selectedId=item.parentId||"problem";refresh()}
  });
  canvas?.addEventListener("keydown",ev=>{const node=ev.target.closest("[data-ws-select]");if(node&&(ev.key==="Enter"||ev.key===" ")){ev.preventDefault();node.dispatchEvent(new MouseEvent("click",{bubbles:true}))}});
  form.onsubmit=ev=>{
   ev.preventDefault();const f=new FormData(form),content=String(f.get("content")||"").trim();if(!content)return;
   const at=new Date().toISOString(),entry={id:crypto.randomUUID(),content,createdBy:currentActor(),createdAt:at};
   if(isFish){entry.group=String(f.get("group")||w.selectedGroup||"");const parentId=String(f.get("parentId")||"");const parent=parentId?w.entries.find(e=>e.id===parentId):null;entry.parentId=parent?.group===entry.group?parent.id:null;w.selectedGroup=entry.group;w.selectedId=entry.id}
   if(isBrain){entry.category=String(f.get("category")||"");entry.votes=0;entry.status="À examiner"}
   if(isWhy){const parentId=String(f.get("parentId")||"problem"),parent=parentId==="problem"?null:w.entries.find(e=>e.id===parentId),depth=parent?(parent.depth||1)+1:1;if(depth>5){alert("Le niveau maximal de cinq pourquoi est atteint.");return}entry.parentId=parentId==="problem"?null:parentId;entry.depth=depth;w.selectedId=entry.id}
   w.entries.push(entry);refresh();
  };
  const entryList=editor.querySelector(".dv-workspace-entry-list");
  entryList.onclick=ev=>{
   const edit=ev.target.closest("[data-ws-edit]"),del=ev.target.closest("[data-ws-delete]"),root=ev.target.closest("[data-ws-root]");
   const item=w.entries.find(e=>e.id===(edit||del||root)?.dataset[edit?"wsEdit":del?"wsDelete":"wsRoot"]);if(!item)return;
   if(edit){const value=prompt("Modifier cet élément :",item.content);if(value===null||!value.trim())return;item.content=value.trim()}
   else if(root){item.rootCause=!item.rootCause}
   else if(del){if(w.entries.some(e=>e.parentId===item.id)){alert("Supprime d’abord les sous-causes rattachées à cet élément.");return}w.entries=w.entries.filter(e=>e.id!==item.id);if(w.selectedId===item.id)w.selectedId=item.parentId||"problem"}
   refresh();
  };
  const legacyLink=$("#dv-ws-link-deviation",editor);
  if(legacyLink)legacyLink.onchange=()=>{const selected=db.deviations.find(d=>d.id===legacyLink.value&&canAccessDeviationRecord(d));if(!selected)return;w.deviationId=selected.id;w.deviationNumber=selected.number;w.problem=selected.description||w.problem;w.updatedAt=new Date().toISOString();saveInvestigationWorkspaces();drawWorkspace(w)};
  const target=$("#dv-ws-target",editor),assign=$("#dv-ws-assign",editor),feedback=$("#dv-ws-feedback",editor);
  target.onchange=()=>{assign.disabled=!target.value};
  assign.onclick=()=>{
   if(!w.deviationId){feedback.textContent="Cet espace n’est pas lié à une déviation. Recrée-le depuis une déviation sélectionnée.";return}
   if(target.value===""){feedback.textContent="Sélectionne une investigation cible.";return}
   if(!w.entries.length){feedback.textContent="Ajoute au moins un élément avant de rattacher l’analyse.";return}
   const d=db.deviations.find(x=>x.id===w.deviationId&&canAccessDeviationRecord(x)),index=Number(target.value),inv=d?.investigations?.[index];
   if(!d||!inv){feedback.textContent="Investigation cible introuvable.";return}
   if(inv.methodId!==w.methodId){feedback.textContent="La méthode de l’espace doit correspondre à celle de l’investigation cible.";return}
   if(inv.status==="Analyse terminée"){feedback.textContent="Cette investigation est terminée. Crée une nouvelle investigation pour préserver son contenu.";return}
   inv.problem="Déviation "+(d.number||w.deviationNumber);inv.deviationNumber=d.number||w.deviationNumber;inv.entries=Array.isArray(inv.entries)?inv.entries:[];
   const ids=new Map(w.entries.map(e=>[e.id,crypto.randomUUID()]));
   inv.entries.push(...w.entries.map(e=>({...structuredClone(e),id:ids.get(e.id),parentId:e.parentId?(ids.get(e.parentId)||null):null,assignedFromWorkspace:w.id})));
   inv.updatedAt=new Date().toISOString();inv.updatedBy=currentActor();inv.workspaceIds=[...(inv.workspaceIds||[]),w.id];
   w.assignedTo={deviationId:d.id,investigationId:inv.id||null,investigationIndex:index,assignedAt:new Date().toISOString(),assignedBy:currentActor()};w.status="Attribué";
   w.updatedAt=new Date().toISOString();saveInvestigationWorkspaces();drawWorkspace(w);save("INVESTIGATION_WORKSPACE_ASSIGNED",d.number+" / "+(inv.number||index+1));
   $("#dv-ws-feedback",editor).textContent="Analyse attribuée à "+(inv.number||"l’investigation sélectionnée")+".";
  };
 };
 $("#dv-ws-create",host).onclick=()=>{
  const methodId=$("#dv-ws-method",host).value,method=INVESTIGATION_METHODS.find(m=>m.id===methodId),deviationId=$("#dv-ws-deviation-create",host).value,selectedDeviation=db.deviations.find(d=>d.id===deviationId&&canAccessDeviationRecord(d)),feedback=$("#dv-ws-create-feedback",host);
  if(!method){feedback.textContent="Sélectionne une méthode d’investigation.";return}
  if(!selectedDeviation){feedback.textContent="Sélectionne le numéro de déviation.";$("#dv-ws-deviation-create",host).focus();return}
  const at=new Date().toISOString(),w={id:crypto.randomUUID(),methodId,title:method.label+" · "+selectedDeviation.number,problem:selectedDeviation.description||"",deviationId:selectedDeviation.id,deviationNumber:selectedDeviation.number,entries:[],selectedId:"problem",selectedGroup:"",status:"Brouillon",createdBy:currentActor(),createdAt:at,updatedAt:at};
  investigationWorkspaces.unshift(w);saveInvestigationWorkspaces();save("INVESTIGATION_WORKSPACE_CREATED",selectedDeviation.number+" / "+method.label);drawWorkspace(w);
  $("#dv-ws-saved-list",host).innerHTML=visibleInvestigationWorkspaces().map(x=>'<button type="button" class="dv-btn dv-btn-secondary" data-ws-open="'+esc(x.id)+'">'+esc(x.deviationNumber||"Déviation non liée")+' · '+esc(x.title)+' · '+esc(x.status||"Brouillon")+'</button>').join("");
  editor.scrollIntoView({behavior:"smooth",block:"start"});
 };
 $("#dv-ws-saved-list",host).onclick=ev=>{const button=ev.target.closest("[data-ws-open]");if(button){const w=investigationWorkspaces.find(x=>x.id===button.dataset.wsOpen);if(w)drawWorkspace(w)}};
}

function render(root,page){
 const host=$("#dv-content",root);if(!host)return;
 const scopedDeviations=visibleDeviations(),scopedEvents=visibleEvents(),scopedIncidents=visibleIncidents();
 const open=scopedDeviations.filter(d=>getDeviationStatus(d)==="En cours");
 const pending=scopedIncidents.filter(i=>i.status==="En attente AQ");
 const stats='<div class="dv-stats"><article><span>Événements</span><b>'+scopedEvents.length+'</b><small>Déclarations reçues</small></article><article><span>Incidents en attente AQ</span><b>'+pending.length+'</b><small>Qualification obligatoire</small></article><article><span>Déviations ouvertes</span><b>'+open.length+'</b><small>Dossiers en cours</small></article><article><span>Actions non vérifiées</span><b>'+scopedDeviations.reduce((n,d)=>n+(d.actions||[]).filter(a=>a.status!=="Vérifiée").length,0)+'</b><small>Suivi des actions</small></article></div>';
 const events=[...scopedEvents].reverse().map(e=>'<tr><td><b>'+esc(e.number)+'</b></td><td>'+esc(String(e.observedAt||"").replace("T"," "))+'</td><td>'+esc(e.companyName||e.companyId)+' / '+esc(e.structureName||e.structureId)+'</td><td>'+esc(e.description)+'</td><td>'+esc(e.orientation)+'</td><td>'+esc(e.status)+'</td><td><button class="dv-btn dv-btn-small" data-view-event="'+e.id+'">Voir</button></td></tr>');
 const incidents=[...scopedIncidents].reverse().map(i=>'<tr><td><b>'+esc(i.number)+'</b></td><td>'+esc(i.eventNumber)+'</td><td>'+esc(i.description)+'</td><td>'+esc(i.status)+'</td><td>'+(["En attente AQ","Complément reçu — en attente AQ"].includes(i.status)?'<button class="dv-btn dv-btn-primary dv-btn-small" data-aq="dev" data-id="'+i.id+'">Confirmer / qualifier déviation</button> <button class="dv-btn dv-btn-small" data-aq="info" data-id="'+i.id+'">Demander un complément</button> <button class="dv-btn dv-btn-small" data-aq="no" data-id="'+i.id+'">Conclure non-déviation</button>':["Complément demandé au déclarant","Demande envoyée au déclarant"].includes(i.status)?'<button class="dv-btn dv-btn-primary dv-btn-small" data-incident-complete="'+i.id+'">Compléter le dossier</button>':i.status==="Clôture proposée — approbation requise"?'<button class="dv-btn dv-btn-primary dv-btn-small" data-incident-close="'+i.id+'">Approuver la clôture</button>':'—')+'</td></tr>');
 const devRows=[...scopedDeviations].reverse().map(d=>{
 const confirmed=(d.causes||[]).filter(c=>c.status==="Confirmée").map(c=>c.description).join("; ")||"À définir";
 const productName=d.designation||d.product||"";
 const productCell=productName?'<button type="button" class="dv-product-link" data-product-name="'+esc(productName)+'" data-product-company="'+esc(d.companyId||"")+'">'+esc(productName)+'</button>':"—";
 const currentStatus=getDeviationStatus(d);
 const severity=String(d.finalClassification||"").toLocaleLowerCase("fr");
 const severityClass=severity.includes("critique")?"critical":severity.includes("majeure")?"major":severity.includes("mineure")?"minor":"neutral";
 const statusClass=currentStatus==="Clôturée"?"success":currentStatus==="Refusée"?"danger":currentStatus==="Annulée"?"muted":"progress";
 return '<tr><td data-label="Référence"><button type="button" class="dv-reference-link" data-open="'+esc(d.id)+'" aria-label="Ouvrir la déviation '+esc(d.number)+'">'+esc(d.number)+'</button></td><td data-label="Initiation">'+esc(dateLabel(d.createdAt))+'</td><td data-label="Acceptation AQ">'+esc(dateLabel(d.aqAcceptedAt))+'</td><td data-label="Produit">'+productCell+'</td><td data-label="Lot">'+esc(d.lots||"—")+'</td><td data-label="Description"><span class="dv-cell-description">'+esc(d.description)+'</span></td><td data-label="Quantité">'+esc([d.impactedQuantity,d.impactedUnit].filter(Boolean).join(" ")||"—")+'</td><td data-label="Causes">'+esc(confirmed)+'</td><td data-label="Type">'+esc(d.type||"—")+'</td><td data-label="Classification"><span class="dv-state-pill '+severityClass+'">'+esc(d.finalClassification||"À déterminer")+'</span></td><td data-label="Statut"><span class="dv-state-pill '+statusClass+'">'+esc(currentStatus)+'</span></td><td data-label="Actions"><div class="dv-row-actions dv-icon-actions"><button type="button" class="dv-icon-action" data-open="'+esc(d.id)+'" data-tooltip="Ouvrir le détail" aria-label="Ouvrir le détail" title="Ouvrir le détail"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg></button><button type="button" class="dv-icon-action" data-plan="'+esc(d.id)+'" data-tooltip="Ouvrir le plan d’action" aria-label="Ouvrir le plan d’action" title="Ouvrir le plan d’action"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4h8M9 3h6a1 1 0 0 1 1 1v2H8V4a1 1 0 0 1 1-1Z"/><rect x="5" y="5" width="14" height="17" rx="2"/><path d="m8 12 2 2 5-5M8 17h8"/></svg></button>'+(!d.aqReview?.decision&&currentStatus==="En cours"?'<button type="button" class="dv-icon-action is-accept" data-aq-decision="accept" data-id="'+esc(d.id)+'" data-tooltip="Accepter la déviation (AQ)" aria-label="Accepter la déviation (AQ)" title="Accepter la déviation (AQ)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7"/></svg></button><button type="button" class="dv-icon-action is-reject" data-aq-decision="reject" data-id="'+esc(d.id)+'" data-tooltip="Refuser la déviation (AQ)" aria-label="Refuser la déviation (AQ)" title="Refuser la déviation (AQ)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 7 10 10M17 7 7 17"/></svg></button>':d.aqReview?.decision?'<span class="dv-muted">Décision AQ : '+esc(d.aqReview.decision)+'</span>':'<span class="dv-muted">Dossier '+esc(currentStatus.toLowerCase())+'</span>')+'</div></td></tr>';
});
 if(page==="dashboard")host.innerHTML=dashboardMarkup();
 if(page==="declare")declaration(host,root);
 if(page==="events")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">REGISTRE</span><h2>Événements déclarés</h2><p>Déclaration simple, qualification différée si nécessaire.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Déclarer</button></div>'+card("Registre des événements",table(["Référence","Observation","Entreprise / structure","Description","Orientation","Statut",""],events));
 if(page==="incidents")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">QUALIFICATION AQ</span><h2>Incidents à évaluer</h2><p>Tout incident non initié directement comme déviation passe par l’évaluation AQ.</p></div></div>'+card("File AQ",table(["Référence","Événement source","Description","Statut","Décision AQ"],incidents));
 if(page==="deviations")host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DOSSIERS QUALITÉ</span><h2>Registre des déviations</h2><p>Suivi chronologique, qualification AQ, lots et classification finale.</p></div><div class="dv-form-actions"><button class="dv-btn dv-btn-secondary" data-export-deviations="csv">Exporter CSV</button><button class="dv-btn dv-btn-primary" data-export-deviations="pdf">Exporter PDF</button></div></div>'+card("Tableau de suivi des déviations",table(["Référence","Date d’initiation","Date d’acceptation AQ","Désignation","N° de lot","Description de la déviation","Quantité impactée","Causes définies","Type","Classification finale","Statut","Actions"],devRows))+'<p class="dv-muted">La clôture est réservée au workflow d’approbation AQ. Les statuts « Annulée » et « Refusée » sont terminaux.</p>';
 if(page==="investigations")investigationWorkspacePage(host);
 if(page==="capa")renderCapaPage(host,root,scopedDeviations);
  if(page==="actions"){const acts=scopedDeviations.flatMap(d=>(d.actions||[]).map(a=>'<tr><td>'+esc(d.number)+'</td><td>'+esc(a.description)+'</td><td>'+esc(a.type)+'</td><td>'+esc(a.owner)+'</td><td>'+esc(a.dueDate)+'</td><td>'+esc(a.observation||"—")+'</td><td>'+esc(a.status)+'</td></tr>'));host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PLAN D’ACTIONS</span><h2>Actions liées aux déviations</h2></div></div>'+card("Actions",table(["Déviation","Action","Type","Responsable","Échéance","Observation","Statut"],acts))}
 if(page==="my-deviations"){
  const user=coreContext()?.user||{},uid=String(user.id||""),name=String(user.username||user.full_name||"");
  // Vue personnelle : seuls les dossiers dont l'utilisateur est le responsable actuel apparaissent ici.
  const mine=scopedDeviations.filter(d=>(uid&&String(d.responsibleUserId||d.reporterId||"")===uid)||(!uid&&name&&(d.responsibleName||d.reporter)===name));
  const rows=mine.slice().reverse().map(d=>'<tr><td><b>'+esc(d.number)+'</b></td><td>'+esc(dateLabel(d.createdAt))+'</td><td>'+esc(d.designation||d.product||d.affectedElement||"—")+'</td><td>'+esc(d.finalClassification||"À déterminer")+'</td><td>'+esc(getDeviationStatus(d))+'</td><td>'+esc(d.workflowStage||d.stage||"Traitement du dossier")+'</td><td><button type="button" class="dv-btn dv-btn-primary dv-btn-small" data-open="'+esc(d.id)+'">Ouvrir</button></td></tr>');
  host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">ESPACE PERSONNEL</span><h2>Mes déviations</h2><p>Déviations dont tu es le responsable désigné. Tu pilotes leur avancement et leur clôture selon le workflow AQ.</p></div></div><div class="dv-stats"><article><span>Mes dossiers</span><b>'+mine.length+'</b><small>Responsable actuel</small></article><article><span>En cours</span><b>'+mine.filter(d=>getDeviationStatus(d)==="En cours").length+'</b><small>À suivre</small></article><article><span>En retard</span><b>'+mine.filter(d=>(d.actions||[]).some(a=>a.dueDate&&new Date(a.dueDate+"T23:59:59")<new Date()&&a.status!=="Vérifiée")).length+'</b><small>Au moins une action échue</small></article></div>'+card("Dossiers sous ma responsabilité",table(["Référence","Date de création","Produit / élément","Classification","Statut","Étape",""],rows));
 }
 if(page==="my-tasks"){
  const context=coreContext(),tasks=window.QUALEXA_NOTIFICATIONS?.listTasks(context?.user?.id)||[];
  // Rattache chaque tâche à son dossier DEVI à partir de l'identifiant de l'action.
  // Le numéro de déviation est une donnée calculée depuis le dossier, jamais saisi librement.
  const taskRows=tasks.map(task=>{
   const deviation=scopedDeviations.find(item=>[...(item.actions||[]),...(item.containment||[])].some(action=>action.id===task.entityId||action.taskId===task.id));
   const reference=deviation?.number||"—";
   const searchable=[task.solution,task.title,task.description,task.dueAt,task.status,reference,task.assigneeName].join(" ").toLocaleLowerCase("fr");
   return {task,reference,searchable};
  });
  const references=[...new Set(taskRows.map(row=>row.reference).filter(value=>value!=="—"))].sort((a,b)=>a.localeCompare(b,"fr"));
  host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">ESPACE PERSONNEL</span><h2>Mes actions</h2><p>Actions qui te sont attribuées dans les solutions QUALEXA, avec leur déviation de rattachement et leur échéance.</p></div></div>'+card("Mes actions",'<div class="dv-action-filters"><label>Rechercher une action<input id="dv-my-actions-search" type="search" placeholder="Référence, action, description, solution…"></label><label>Filtrer par déviation<select id="dv-my-actions-deviation"><option value="">Toutes les déviations</option>'+references.map(reference=>'<option value="'+esc(reference)+'">'+esc(reference)+'</option>').join("")+'</select></label><button type="button" class="dv-btn dv-btn-secondary" id="dv-my-actions-reset">Réinitialiser</button></div><p class="dv-muted" id="dv-my-actions-count" aria-live="polite"></p><div id="dv-my-actions-table"></div>');
  const search=$("#dv-my-actions-search",host),filter=$("#dv-my-actions-deviation",host),tableHost=$("#dv-my-actions-table",host),count=$("#dv-my-actions-count",host);
  // Les deux filtres sont combinés ; la recherche porte sur toutes les colonnes visibles et la référence.
  const renderMyActions=()=>{
   const query=search.value.trim().toLocaleLowerCase("fr"),selected=filter.value;
   const visible=taskRows.filter(row=>(!selected||row.reference===selected)&&(!query||row.searchable.includes(query)));
   count.textContent=visible.length+" action(s) affichée(s) sur "+taskRows.length+".";
   tableHost.innerHTML=visible.length?table(["Déviation","Solution","Action","Description","Échéance","Statut"],visible.map(({task,reference})=>'<tr><td>'+esc(reference)+'</td><td>'+esc(task.solution)+'</td><td>'+esc(task.title)+'</td><td>'+esc(task.description||"—")+'</td><td>'+esc(task.dueAt||"—")+'</td><td>'+esc(task.status)+'</td></tr>')):'<div class="dv-empty">Aucune action ne correspond aux filtres sélectionnés.</div>';
  };
  search.addEventListener("input",renderMyActions);filter.addEventListener("change",renderMyActions);
  $("#dv-my-actions-reset",host).onclick=()=>{search.value="";filter.value="";renderMyActions()};
  renderMyActions();
 }
 if(page==="settings")settings(host,root);
 host.querySelectorAll("[data-page-go]").forEach(b=>b.onclick=()=>nav(root,b.dataset.pageGo));
 host.querySelectorAll("[data-aq]").forEach(b=>b.onclick=()=>aqDecision(b.dataset.id,b.dataset.aq,root));
 host.querySelectorAll("[data-incident-complete]").forEach(b=>b.onclick=()=>completeIncidentRequest(b.dataset.incidentComplete,root));
 host.querySelectorAll("[data-incident-close]").forEach(b=>b.onclick=()=>approveIncidentClosure(b.dataset.incidentClose,root));
 host.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>detail(b.dataset.open,root));
 host.querySelectorAll("[data-product-name]").forEach(button=>button.onclick=()=>openProductDialog(button.dataset.productName,button.dataset.productCompany,root));
 host.querySelectorAll("[data-export-deviations]").forEach(b=>b.onclick=()=>b.dataset.exportDeviations==="csv"?exportDeviationsCSV():exportDeviationsPDF());
 host.querySelectorAll("[data-aq-decision]").forEach(b=>b.onclick=()=>decideDeviationAQ(b.dataset.id,b.dataset.aqDecision,root));
 host.querySelectorAll("[data-plan]").forEach(b=>b.onclick=()=>actionPlan(b.dataset.plan,root));
 host.querySelectorAll("[data-view-event]").forEach(b=>b.onclick=()=>{const e=db.events.find(x=>x.id===b.dataset.viewEvent);alert(e.number+"\nObservation : "+e.observedAt+"\nSaisie : "+e.createdAt+"\n"+e.companyId+" / "+e.structureId+"\n"+e.description)});
}

function renderCapaPage(host,root,scopedDeviations){
 const rows=buildCapaRows(scopedDeviations),late=rows.filter(x=>x.status==="En retard").length,open=rows.filter(x=>x.status!=="Réalisée").length;
 const users=companyUsers();
 let reminderChanges=false;
 rows.forEach(row=>{
  if(row.status==="Réalisée")return;
  const assignee=users.find(u=>u.id===row.ownerId||(u.full_name||u.username)===row.owner);
  const userId=row.ownerId||assignee?.id;if(!userId||!row.dueDate)return;
  const today=new Date();today.setHours(0,0,0,0);const due=new Date(row.dueDate+"T00:00:00");const days=Math.ceil((due-today)/86400000);
  const kind=days<0?"overdue":days<=2?"due-soon":"";if(!kind)return;
  row.raw.capaReminders??={};const marker=kind+"@"+row.dueDate;if(row.raw.capaReminders[ marker ])return;
  const service=window.QUALEXA_NOTIFICATIONS;if(!service?.notifyUser)return;
  service.notifyUser({id:"capa-"+row.actionId+"-"+kind+"-"+row.dueDate,userId,type:kind==="overdue"?"CAPA_OVERDUE":"CAPA_DUE_SOON",solution:"DEVI",entityId:row.actionId,title:kind==="overdue"?"Action CAPA en retard":"Échéance CAPA proche",message:row.deviationNumber+" — "+row.description+" · échéance "+row.dueDate});
  row.raw.capaReminders[marker]=new Date().toISOString();reminderChanges=true;
 });
 if(reminderChanges)save("CAPA_DEADLINE_REMINDER_SENT","Rappels d’échéance CAPA");
 const cards=rows.map(row=>{
  const assignee=users.find(u=>u.id===row.ownerId||(u.full_name||u.username)===row.owner)||null;
  const email=row.ownerEmail||assignee?.professional_email||assignee?.email||"";
  const subject="Action CAPA — "+row.deviationNumber+" — "+row.actionNumber;
  const body="Bonjour "+(row.owner||"")+",\n\nDans le cadre de la déviation "+row.deviationNumber+" — "+row.deviationTitle+", une action CAPA t’est attribuée :\n\nAction : "+row.description+"\nÉchéance : "+row.dueDate+"\n\nMerci de réaliser cette action dans le délai prévu, de documenter les opérations effectuées et de joindre les preuves justificatives dans QUALEXA. En cas de difficulté, informe l’AQ avant l’échéance.\n\nCordialement";
  const mail=email?"<a class=\"dv-btn dv-btn-secondary dv-btn-small\" href=\"mailto:"+esc(email)+"?subject="+encodeURIComponent(subject)+"&body="+encodeURIComponent(body)+"\">Préparer l’e-mail</a>":"<span class=\"dv-muted\">Adresse e-mail professionnelle non renseignée</span>";
  return '<article class="dv-capa-card"><header><div><span class="dv-kicker">'+esc(row.deviationNumber)+' · '+esc(row.actionNumber)+'</span><h3>'+esc(row.description)+'</h3><p>'+esc(row.deviationTitle)+'</p></div><span class="dv-capa-status '+(row.status==="En retard"?"is-late":row.status==="Réalisée"?"is-done":"")+'">'+esc(row.status)+'</span></header><div class="dv-capa-meta"><span><b>Responsable</b>'+esc(row.owner||"Non attribué")+'</span><span><b>Deadline</b>'+esc(row.dueDate||"Non définie")+'</span><span><b>Type</b>'+esc(row.type||"—")+'</span></div><label class="dv-capa-progress-label">Avancement · '+row.progress+' %<progress max="100" value="'+row.progress+'"></progress></label><details><summary>Mettre à jour l’action et joindre une preuve</summary><form class="dv-form dv-capa-update" data-capa-update data-deviation-id="'+esc(row.deviationId)+'" data-action-id="'+esc(row.actionId)+'"><div class="dv-form-grid"><label>Statut<select name="status"><option value="À réaliser"'+(row.status==="À réaliser"||row.status==="En retard"?" selected":"")+'>À réaliser</option><option value="En cours"'+(row.status==="En cours"?" selected":"")+'>En cours</option><option value="Réalisée"'+(row.status==="Réalisée"?" selected":"")+'>Réalisée</option></select></label><label>Avancement (%)<input name="progress" type="number" min="0" max="100" value="'+row.progress+'"></label><label class="dv-span-2">Compte rendu de réalisation / commentaire<textarea name="comment" rows="2" placeholder="Obligatoire pour passer à Réalisée"></textarea></label><label>Preuve — nom du document<input name="evidenceName" placeholder="Ex. Rapport de vérification"></label><label>Référence documentaire<input name="evidenceReference" placeholder="Ex. DOC-QA-2026-001"></label></div><button class="dv-btn dv-btn-primary dv-btn-small">Enregistrer la mise à jour</button></form></details><div class="dv-capa-evidence"><b>Preuves enregistrées</b>'+(row.evidence.length?'<ul>'+row.evidence.map(e=>'<li>'+esc(e.name)+' · '+esc(e.reference||"Référence non précisée")+' <small>'+esc(e.addedAt||"")+'</small></li>').join("")+'</ul>':'<p class="dv-muted">Aucune preuve référencée.</p>')+'</div><footer>'+mail+' <button class="dv-btn dv-btn-small dv-btn-secondary" data-open="'+esc(row.deviationId)+'">Ouvrir la déviation</button></footer></article>';
 }).join("");
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">ACTION & PRÉVENTION</span><h2>Suivi des CAPA</h2><p>Actions issues des plans d’action de déviations clôturées. La clôture de la déviation ne clôture pas les actions CAPA.</p></div></div><div class="dv-stats"><article><span>Actions CAPA</span><b>'+rows.length+'</b><small>Issues des déviations clôturées</small></article><article><span>À suivre</span><b>'+open+'</b><small>Non réalisées</small></article><article><span>En retard</span><b>'+late+'</b><small>Échéance dépassée</small></article><article><span>Réalisées</span><b>'+(rows.length-open)+'</b><small>En attente ou prêtes pour vérification d’efficacité</small></article></div><div class="dv-capa-filters"><label>Rechercher<input type="search" id="dv-capa-search" placeholder="Déviation, action, responsable…"></label><label>Statut<select id="dv-capa-status"><option value="">Tous les statuts</option>'+["À réaliser","En cours","Réalisée","En retard"].map(s=>'<option>'+s+'</option>').join("")+'</select></label><label>Responsable<select id="dv-capa-owner"><option value="">Tous les responsables</option>'+[...new Set(rows.map(x=>x.owner).filter(Boolean))].sort().map(x=>'<option>'+esc(x)+'</option>').join("")+'</select></label></div><div id="dv-capa-list" class="dv-capa-list">'+(cards||'<div class="dv-empty">Aucune action CAPA issue d’une déviation clôturée.</div>')+'</div>';
 const filter=()=>{const q=$("#dv-capa-search",host).value.toLocaleLowerCase(),st=$("#dv-capa-status",host).value,owner=$("#dv-capa-owner",host).value;host.querySelectorAll(".dv-capa-card").forEach(card=>{const text=card.textContent.toLocaleLowerCase();const status=card.querySelector(".dv-capa-status")?.textContent;card.hidden=!!((q&&!text.includes(q))||(st&&status!==st)||(owner&&!text.includes(owner.toLocaleLowerCase())));});};
 ["dv-capa-search","dv-capa-status","dv-capa-owner"].forEach(id=>$("#"+id,host).addEventListener("input",filter));
 host.querySelectorAll("[data-capa-update]").forEach(form=>form.onsubmit=ev=>{ev.preventDefault();const d=db.deviations.find(x=>x.id===form.dataset.deviationId&&canAccessDeviationRecord(x));if(!d||getDeviationStatus(d)!=="Clôturée")return;const action=d.actions?.find(x=>x.id===form.dataset.actionId),user=coreContext()?.user,ownerMatches=action&&(action.ownerId?action.ownerId===user?.id:(action.owner===(user?.full_name||user?.username)));const privileged=["global_admin","quality_assurance","structure_moderator"].includes(user?.role)||user?.id==="local-admin";if(!ownerMatches&&!privileged){alert("Seul le responsable de l’action ou un utilisateur AQ habilité peut mettre à jour cette CAPA.");return}const f=new FormData(form),status=String(f.get("status")),comment=String(f.get("comment")||"").trim(),actor=currentActor();try{Object.assign(d,recordCapaProgress(d,form.dataset.actionId,{status,progress:f.get("progress"),comment,actor}));const name=String(f.get("evidenceName")||"").trim();if(name)Object.assign(d,addCapaEvidence(d,form.dataset.actionId,{name,reference:f.get("evidenceReference"),actor}));if(action?.taskId)window.QUALEXA_NOTIFICATIONS?.updateTaskStatus?.(action.taskId,{status:status==="Réalisée"?"Terminée":status==="À réaliser"?"À faire":"En cours",actor});save("CAPA_ACTION_UPDATED",d.number+" / "+form.dataset.actionId);render(root,"capa");}catch(error){alert(error.message)}});
 host.querySelectorAll("[data-open]").forEach(b=>b.onclick=()=>detail(b.dataset.open,root));
}

function decideDeviationAQ(id,decision,root){
 const d=db.deviations.find(x=>x.id===id&&canAccessDeviationRecord(x));if(!d||d.aqReview?.decision)return;
 const accepting=decision==="accept",dialog=document.createElement("dialog");dialog.className="dv-dialog dv-decision-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><button type="button" class="dv-close" aria-label="Fermer">×</button><span class="dv-kicker">DÉCISION AQ</span><h2>'+esc(d.number)+'</h2><p class="dv-muted">'+(accepting?"Confirmer la prise en charge de cette déviation.":"Refuser la qualification de cette déclaration comme déviation. Le dossier et son historique seront conservés.")+'</p><form id="dv-aq-decision-form" class="dv-form"><label class="dv-block-label">Justification AQ *<textarea name="rationale" rows="4" required minlength="10" placeholder="Motiver la décision et préciser les éléments examinés…"></textarea></label><label class="dv-block-label">Suite à donner (facultatif)<textarea name="followUp" rows="2" placeholder="Complément attendu, requalification, autre orientation…"></textarea></label><div class="dv-form-actions"><button type="button" class="dv-btn dv-btn-secondary" data-cancel>Annuler</button><button type="submit" class="dv-btn '+(accepting?"dv-btn-primary":"dv-btn-danger")+'">'+(accepting?"Confirmer l’acceptation":"Confirmer le refus")+'</button></div></form></div>';
 root.append(dialog);dialog.showModal();dialog.querySelector(".dv-close").onclick=()=>dialog.close();dialog.querySelector("[data-cancel]").onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.querySelector("form").onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget),rationale=String(f.get("rationale")||"").trim();if(rationale.length<10){alert("La justification AQ doit contenir au moins 10 caractères.");return}
  const at=new Date().toISOString(),actor=currentActor(),followUp=String(f.get("followUp")||"").trim();
  d.aqReview={decision:accepting?"Déviation acceptée":"Déviation refusée",at,by:actor,rationale,followUp};
  if(accepting){d.aqAcceptedAt=at;d.aqAcceptedBy=actor;d.aqAcceptanceRationale=rationale;d.status="Acceptée AQ";d.deviationStatus="En cours";}
  else{d.aqRejectedAt=at;d.aqRejectedBy=actor;d.aqRejectionRationale=rationale;d.status="Refusée AQ";d.deviationStatus="Refusée";d.deviationStatusChangedAt=at;d.deviationStatusChangedBy=actor;d.deviationStatusReason=rationale;d.statusHistory??=[];d.statusHistory.push({status:"Refusée",at,actor,reason:rationale});}
  d.history??=[];d.history.push({at,action:accepting?"AQ_DEVIATION_ACCEPTED":"AQ_DEVIATION_REJECTED",actor,details:rationale+(followUp?" | Suite : "+followUp:"")});
  const source=db.events.find(e=>e.deviationId===d.id);if(source)source.status=accepting?"Déviation acceptée AQ":"Déviation refusée AQ";
  save(accepting?"AQ_DEVIATION_ACCEPTED":"AQ_DEVIATION_REJECTED",d.number);dialog.close();render(root,"deviations");
 };
}

function updateNavIndicators(root){
 const pending=visibleIncidents().filter(i=>["En attente AQ","Complément reçu — en attente AQ"].includes(i.status)).length;
 const open=visibleDeviations().filter(d=>getDeviationStatus(d)==="En cours").length;
 const late=buildCapaRows(visibleDeviations()).filter(row=>row.status==="En retard").length;
 const user=coreContext()?.user||{};
 const mine=visibleDeviations().filter(d=>String(d.responsibleUserId||d.reporterId||"")===String(user.id||"")).length;
 const counts={incidents:pending,deviations:open,capa:late,"my-deviations":mine};
 root.querySelectorAll("[data-page]").forEach(button=>{
  const count=counts[button.dataset.page]||0;
  let badge=button.querySelector(".dv-nav-count");
  if(count&&!badge){badge=document.createElement("span");badge.className="dv-nav-count";button.append(badge)}
  if(badge){badge.textContent=String(count);badge.hidden=!count;button.setAttribute("aria-label",button.textContent.trim())}
 });
}
function nav(root,p){root.querySelectorAll("[data-page]").forEach(b=>b.classList.toggle("active",b.dataset.page===p));updateNavIndicators(root);render(root,p)}
function coreContext(){return window.QUALEXA_CORE_CONTEXT?.()||null}
function canAccessOrganizationRecord(record){
 const user=coreContext()?.user;if(!user||!record)return false;
 if(user.role==="global_admin"||user.id==="local-admin"||(Array.isArray(user.roles)&&user.roles.includes("global_admin")))return true;
 const companyId=record.companyId||record.company_id||"";
 const structureId=record.structureId||record.structure_id||"";
 const department=record.department||record.structureName||"";
 if(!user.company_id||companyId!==user.company_id)return false;
 const assignedRoles=Array.isArray(user.roles)&&user.roles.length?user.roles:[user.role];
 // Les investigateurs DEVI disposent d’un périmètre de lecture et d’intervention à l’échelle de leur entreprise.
 if(assignedRoles.includes("devi_investigator")||assignedRoles.includes("devi_lead_investigator"))return true;
 if(assignedRoles.includes("structure_moderator"))return true;
 if(assignedRoles.includes("quality_assurance")){
  const allowed=Array.isArray(user.authorized_structure_ids)?user.authorized_structure_ids:[];
  return !!structureId&&allowed.includes(structureId);
 }
 if(user.structure_id)return !!structureId&&user.structure_id===structureId;
 return !!department&&String(user.department||"").trim()===String(department).trim();
}
function canAccessDeviationRecord(deviation){return canAccessOrganizationRecord(deviation)}
function canAccessEventRecord(event){return canAccessOrganizationRecord(event)}
function visibleDeviations(){return db.deviations.filter(canAccessDeviationRecord)}
function visibleEvents(){return db.events.filter(canAccessEventRecord)}
function visibleIncidents(){const eventIds=new Set(visibleEvents().map(event=>event.id));return db.incidents.filter(incident=>eventIds.has(incident.eventId))}
function visibleInvestigationWorkspaces(){return investigationWorkspaces.filter(workspace=>{const deviation=db.deviations.find(item=>item.id===workspace.deviationId);return !!deviation&&canAccessDeviationRecord(deviation)})}
function currentActor(){const u=coreContext()?.user;return u?.username||u?.full_name||"Utilisateur connecté"}
function companyUsers(){return coreContext()?.users||[]}
function userOptions(){return companyUsers().map(u=>'<option value="'+esc(u.full_name||u.username)+'"></option><option value="'+esc(u.username)+'"></option>').join("")}
function declaration(host,root){
 const draftKey="qualexa.devi.event-draft.v2";
 const draft=(()=>{try{return JSON.parse(localStorage.getItem(draftKey)||"{}")}catch{return {}}})();
 const context=coreContext(),user=context?.user||{},company=context?.company||{},structure=context?.structure||{};
 const companyId=user.company_id||"",structureId=user.structure_id||"";
 const categories=["Process","Produit","Documentation","Environnement","Systèmes informatiques","Équipements"];
 const deviationTypes=DEVIATION_TYPES;
 const sources=["Observation directe","Contrôle en cours de processus","Contrôle qualité","Audit / inspection","Réclamation","E-Logbook","Autre"];
 const deviationSources=["Constat","Résultat OOS","Résultat OOT","Réclamation client","Audit","Autre"];
 const val=(name,fallback="")=>esc(draft[name]??fallback);
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">DÉCLARATION RAPIDE</span><h2>Déclarer un événement qualité</h2><p>Choisis d’abord le type de déclaration. Les informations d’identité et d’organisation proviennent de QUALEXA CORE.</p></div></div>'+
 '<form id="dv-form" class="dv-card dv-form" novalidate>'+
 '<div class="dv-section-heading"><span>01</span><div><b>Nature de l’événement</b><small>Incident ou déviation</small></div></div>'+
 '<div class="dv-orientation"><label><input type="radio" name="orientation" value="incident" '+(draft.orientation!=="deviation"?"checked":"")+'> <span><b>Incident</b><small>Déclaration simplifiée, puis évaluation AQ.</small></span></label>'+
 '<label><input type="radio" name="orientation" value="deviation" '+(draft.orientation==="deviation"?"checked":"")+'> <span><b>Déviation</b><small>Ouverture directe d’un dossier complet.</small></span></label></div>'+
 '<div class="dv-callout"><b>'+esc(company.name||"Entreprise non définie dans CORE")+'</b> · '+esc(structure.name||"Structure non définie dans CORE")+'<br><small>Déclarant : '+esc(user.username||user.full_name||"Session non identifiée")+'</small></div>'+
 '<input type="hidden" name="companyId" value="'+esc(companyId)+'"><input type="hidden" name="structureId" value="'+esc(structureId)+'"><input type="hidden" name="reporter" value="'+esc(user.username||user.full_name||"")+'">'+
 '<div class="dv-incident-fields" id="dv-incident-fields">'+
 '<div class="dv-section-heading dv-compact-heading"><span>02</span><div><b>Informations essentielles</b><small>Déclaration simplifiée d’un incident</small></div></div>'+
 '<div class="dv-form-grid dv-compact-grid"><label>Date et heure *<input name="observedAt" type="datetime-local" value="'+val("observedAt",now())+'" required></label>'+
 '<label>Source<select name="source">'+sources.map(x=>'<option'+(draft.source===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Catégorie<select name="type">'+categories.map(x=>'<option'+(draft.type===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Élément concerné<input name="affectedElement" value="'+val("affectedElement")+'" placeholder="Produit, lot, équipement…"></label></div>'+
 '<label class="dv-block-label dv-compact-description">Description de l’incident *<textarea name="description" rows="3" minlength="10" required placeholder="Décris brièvement les faits constatés.">'+val("description")+'</textarea></label></div>'+
 '<div class="dv-deviation-fields" id="dv-deviation-fields" hidden>'+
 '<div class="dv-accordion-toolbar"><span>Rubriques de la déclaration</span><div><button type="button" class="dv-btn dv-btn-secondary" data-accordion-expand>Développer tout</button><button type="button" class="dv-btn dv-btn-secondary" data-accordion-collapse>Réduire tout</button></div></div>'+
 '<section class="dv-declaration-panel is-open active" data-declaration-panel="identity">'+
 '<button type="button" class="dv-accordion-heading" data-accordion-toggle="identity" aria-expanded="true"><span class="dv-tab-number">01</span><span><b>Identification et circonstances</b><small>Contexte, moment et périmètre de la déviation</small></span><small class="dv-accordion-state" data-tab-state>À compléter</small><span class="dv-accordion-chevron" aria-hidden="true">⌄</span></button>'+
 '<div class="dv-form-grid"><label>Date et heure de détection *<input name="observedAt" type="datetime-local" value="'+val("observedAt",now())+'" required></label>'+
 '<label>Source de la déviation *<select name="deviationSource" required><option value="">Sélectionner une source</option>'+deviationSources.map(x=>'<option value="'+esc(x)+'"'+(draft.deviationSource===x?' selected':'')+'>'+esc(x)+'</option>').join("")+'</select></label>'+
 '<label>Type de déviation<select name="type">'+deviationTypes.map(x=>'<option value="'+esc(x)+'"'+(draft.type===x?' selected':'')+'>'+esc(x)+'</option>').join("")+'</select></label>'+
 '<label>Étape du processus concernée<input name="processStep" value="'+val("processStep")+'" placeholder="Fabrication, conditionnement, contrôle…"></label>'+
 '</div></section>'+
 '<section class="dv-declaration-panel" data-declaration-panel="description">'+
 '<button type="button" class="dv-accordion-heading" data-accordion-toggle="description" aria-expanded="false"><span class="dv-tab-number">02</span><span><b>Description de la déviation</b><small>Décrire les faits de manière objective, sans conclure sur les causes</small></span><small class="dv-accordion-state" data-tab-state>À compléter</small><span class="dv-accordion-chevron" aria-hidden="true">⌄</span></button>'+
 '<label class="dv-block-label">Description factuelle de l’écart constaté *<textarea name="description" rows="5" minlength="10" required placeholder="Que s’est-il passé ? Où ? Quand ? Dans quelles circonstances ?">'+val("description")+'</textarea></label>'+
 '<div class="dv-form-grid"><label>Situation attendue<textarea name="expectedSituation" rows="3" placeholder="Ce qui aurait dû se produire…">'+val("expectedSituation")+'</textarea></label>'+
 '<label>Situation constatée<textarea name="observedSituation" rows="3" placeholder="Ce qui a réellement été observé…">'+val("observedSituation")+'</textarea></label></div></section>'+
 '<section class="dv-declaration-panel" data-declaration-panel="complement">'+
 '<button type="button" class="dv-accordion-heading" data-accordion-toggle="complement" aria-expanded="false"><span class="dv-tab-number">03</span><span><b>Informations complémentaires</b><small>Exigence concernée, première évaluation et mesures déjà prises</small></span><small class="dv-accordion-state" data-tab-state>Facultatif</small><span class="dv-accordion-chevron" aria-hidden="true">⌄</span></button>'+
 '<div class="dv-form-grid"><label>Nature de la déviation<select name="deviationNature">'+["","Écart aux BPF","Écart à une procédure / instruction","Écart au procédé","Écart documentaire","Écart équipement / utilités","Écart contrôle qualité","Écart environnemental","Autre"].map(x=>'<option'+((draft.deviationNature||"")===x?' selected':'')+'>'+ (x||"Sélectionner") +'</option>').join("")+'</select></label>'+
 '<label>Classification initiale<select name="initialClassification">'+["À déterminer","Mineure","Majeure","Critique"].map(x=>'<option'+((draft.initialClassification||"À déterminer")===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label>'+
 '<label>Exigence / procédure non respectée<input name="requirementReference" value="'+val("requirementReference")+'" placeholder="Exigence BPF, SOP, instruction…"></label>'+
 '<label>Référence documentaire<input name="documentReference" value="'+val("documentReference")+'"></label>'+
 '<label>Mesures immédiates déjà prises<textarea name="immediateMeasures" rows="3" placeholder="Isolement, arrêt, blocage, information AQ…">'+val("immediateMeasures")+'</textarea></label>'+
 '<label>Impact potentiel identifié<textarea name="potentialImpact" rows="3" placeholder="Qualité produit, lot, procédé, patient, données…">'+val("potentialImpact")+'</textarea></label></div>'+
 '<p class="dv-muted">La classification et l’impact définitifs seront évalués et validés par AQ. La cause racine sera traitée pendant l’investigation.</p></section>'+
 '<section class="dv-declaration-panel" data-declaration-panel="attachments">'+
 '<button type="button" class="dv-accordion-heading" data-accordion-toggle="attachments" aria-expanded="false"><span class="dv-tab-number">04</span><span><b>Pièces justificatives</b><small>Ajouter les éléments utiles à la compréhension de la déviation</small></span><small class="dv-accordion-state" data-tab-state>Facultatif</small><span class="dv-accordion-chevron" aria-hidden="true">⌄</span></button>'+
 '<label class="dv-block-label">Documents, photos ou enregistrements<input name="files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"></label>'+
 '<div id="dv-file-list" class="dv-file-list"><span class="dv-muted">Aucun fichier sélectionné.</span></div>'+
 '<p class="dv-muted">Prototype local : seuls les noms, formats et tailles des fichiers sont conservés ; le contenu n’est pas encore stocké.</p></section>'+
 '</div>'+
 '<div class="dv-incident-attachments" id="dv-incident-attachments"><label class="dv-block-label">Pièces jointes (facultatif)<input name="files" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"></label><div class="dv-file-list" id="dv-incident-file-list"></div></div>'+
 '<div class="dv-form-actions"><button type="button" class="dv-btn dv-btn-secondary" id="dv-save-draft">Enregistrer le brouillon</button><button type="submit" class="dv-btn dv-btn-primary">Soumettre la déclaration</button><span id="dv-draft-status" class="dv-muted" role="status">Brouillon local disponible</span></div>'+
 '<div id="dv-form-error" class="dv-form-error" role="alert" aria-live="polite"></div></form>';
 const form=$("#dv-form",host),deviationFields=$("#dv-deviation-fields",host),incidentFields=$("#dv-incident-fields",host),incidentAttachments=$("#dv-incident-attachments",host);
 const fileInputs=[...form.querySelectorAll('input[type="file"]')],fileList=$("#dv-file-list",host),incidentFileList=$("#dv-incident-file-list",host);
 // Les onglets restent librement accessibles ; leur état indique les champs obligatoires encore manquants.
 const tabStatus=()=>{
  const tabs=[...deviationFields.querySelectorAll("[data-accordion-toggle]")];
  tabs.forEach(tab=>{
   const panel=tab.closest("[data-declaration-panel]");
   const required=[...(panel?.querySelectorAll("[required]")||[])];
   const missing=required.filter(field=>!String(field.value||"").trim()||(field.minLength>0&&String(field.value||"").trim().length<field.minLength));
   const state=tab.querySelector("[data-tab-state]");
   panel?.classList.toggle("has-errors",missing.length>0);
   if(state)state.textContent=required.length?(missing.length?missing.length+" obligatoire(s) manquant(s)":"Complet"):"Facultatif";
   tab.setAttribute("aria-label",(tab.querySelector("b")?.textContent||"Rubrique")+" : "+(required.length?(missing.length?missing.length+" champ(s) obligatoire(s) manquant(s)":"champs obligatoires renseignés"):"aucun champ obligatoire"));
  });
 };
 const firstIncompleteTab=()=>[...deviationFields.querySelectorAll("[data-accordion-toggle]")].find(tab=>{
  const panel=tab.closest("[data-declaration-panel]");
  return [...(panel?.querySelectorAll("[required]")||[])].some(field=>!String(field.value||"").trim()||(field.minLength>0&&String(field.value||"").trim().length<field.minLength));
 });
 // Chaque rubrique est un accordéon indépendant ; les commandes globales ouvrent ou ferment les quatre rubriques.
 const setPanelOpen=(panel,open)=>{if(!panel)return;panel.classList.toggle("is-open",open);const trigger=panel.querySelector("[data-accordion-toggle]");if(trigger)trigger.setAttribute("aria-expanded",String(open))};
 const setTab=(key)=>{const panel=deviationFields.querySelector('[data-declaration-panel="'+key+'"]');setPanelOpen(panel,true);panel?.scrollIntoView({behavior:"smooth",block:"nearest"});tabStatus()};
 const expandAll=()=>deviationFields.querySelectorAll("[data-declaration-panel]").forEach(panel=>setPanelOpen(panel,true));
 const collapseAll=()=>deviationFields.querySelectorAll("[data-declaration-panel]").forEach(panel=>setPanelOpen(panel,false));
 const toggleOrientation=()=>{const deviation=form.elements.orientation.value==="deviation";const wasHidden=deviationFields.hidden;deviationFields.hidden=!deviation;incidentFields.hidden=deviation;incidentAttachments.hidden=deviation;for(const el of form.elements){if(el.name&&el.name!=="orientation"&&el.type!=="file"&&el.type!=="hidden")el.disabled=deviation?!!el.closest("#dv-incident-fields, #dv-incident-attachments"):!!el.closest("#dv-deviation-fields");}if(deviation&&wasHidden)setTab("identity")};
 const values=()=>{const data={};for(const [k,v] of new FormData(form).entries())if(k!=="files")data[k]=v;return data;};
 const updateFiles=()=>{const files=fileInputs.flatMap(input=>[...input.files]);const markup=files.length?files.map(f=>'<span class="dv-file-chip">'+esc(f.name)+' · '+Math.ceil(f.size/1024)+' Ko</span>').join(""):'<span class="dv-muted">Aucun fichier sélectionné.</span>';if(fileList)fileList.innerHTML=markup;if(incidentFileList)incidentFileList.innerHTML=markup;};
 const persistDraft=()=>{const data=values();localStorage.setItem(draftKey,JSON.stringify({...data,savedAt:new Date().toISOString()}));$("#dv-draft-status",host).textContent="Brouillon enregistré · "+new Date().toLocaleTimeString()};

 form.addEventListener("input",()=>{persistDraft();if(form.elements.orientation.value==="deviation")tabStatus()});form.addEventListener("change",()=>{toggleOrientation();persistDraft();updateFiles();if(form.elements.orientation.value==="deviation")tabStatus()});
 // Délégation d'événements : les commandes restent actives même si le contenu du formulaire est réaffiché.
 deviationFields.addEventListener("click",event=>{
  const trigger=event.target.closest("[data-accordion-toggle]");
  if(trigger&&deviationFields.contains(trigger)){const panel=trigger.closest("[data-declaration-panel]");setPanelOpen(panel,!panel.classList.contains("is-open"));return}
  if(event.target.closest("[data-accordion-expand]")){expandAll();return}
  if(event.target.closest("[data-accordion-collapse]")){collapseAll()}
 });
 $("#dv-save-draft",host).onclick=()=>{persistDraft();alert("Brouillon enregistré dans ce navigateur.")};
 fileInputs.forEach(input=>input.addEventListener("change",updateFiles));updateFiles();toggleOrientation();
 form.onsubmit=ev=>{
  ev.preventDefault();ev.stopPropagation();
  const data=values(),errors=validateEventDeclaration(data);
  // La soumission est unique et finale : tous les champs marqués obligatoires des quatre onglets sont contrôlés ensemble.
  if(data.orientation==="deviation"){
   tabStatus();
   const incomplete=firstIncompleteTab();
   if(incomplete){setTab(incomplete.dataset.accordionToggle);const panel=incomplete.closest("[data-declaration-panel]");const field=[...(panel?.querySelectorAll("[required]")||[])].find(item=>!String(item.value||"").trim()||(item.minLength>0&&String(item.value||"").trim().length<item.minLength));field?.focus();$("#dv-form-error",host).textContent="Soumission impossible : complète les champs obligatoires de l’onglet « "+(incomplete.querySelector("b")?.textContent||"") +" ». Tous les onglets sont vérifiés avant l’enregistrement.";return}
   if(!deviationSources.includes(String(data.deviationSource||"")))errors.push("Sélectionne une source de déviation parmi les valeurs proposées.");
  }
  if(!context?.user)errors.push("Session CORE introuvable : reconnecte-toi avant de déclarer un événement.");
  if(!companyId||!structureId)errors.push("L’entreprise et la structure doivent être renseignées dans ton profil CORE.");
  if(errors.length){$("#dv-form-error",host).textContent=errors.join(" ");return}
  const createdAt=new Date().toISOString(),orientation=data.orientation;
  const e={id:crypto.randomUUID(),number:nextNumber("EVT",db.events),createdAt,observedAt:data.observedAt,observedDate:data.observedAt.slice(0,10),observedTime:data.observedAt.slice(11,16),companyId,companyName:company.name||"",structureId,structureName:structure.name||"",reporter:user.username||user.full_name||"",reporterId:user.id||"",source:orientation==="deviation"?(data.deviationSource||""):data.source,deviationSource:orientation==="deviation"?(data.deviationSource||""):"",type:data.type,designation:String(data.designation||"").trim(),lots:String(data.lots||"").trim(),impactedQuantity:String(data.impactedQuantity||"").trim(),impactedUnit:String(data.impactedUnit||"").trim(),description:data.description.trim(),affectedElement:String(data.affectedElement||"").trim(),initialClassification:orientation==="deviation"?data.initialClassification:"",documentReference:orientation==="deviation"?String(data.documentReference||"").trim():"",processStep:String(data.processStep||"").trim(),expectedSituation:String(data.expectedSituation||"").trim(),observedSituation:String(data.observedSituation||"").trim(),deviationNature:String(data.deviationNature||"").trim(),requirementReference:String(data.requirementReference||"").trim(),immediateMeasures:String(data.immediateMeasures||"").trim(),potentialImpact:String(data.potentialImpact||"").trim(),orientation,attachments:fileInputs.flatMap(input=>[...input.files]).map(f=>({name:f.name,size:f.size,type:f.type,lastModified:f.lastModified})),status:"Soumis"};
  db.events.push(e);
  if(orientation==="incident"){db.incidents.push({id:crypto.randomUUID(),number:nextNumber("INC",db.incidents),eventId:e.id,eventNumber:e.number,description:e.description,status:"En attente AQ",createdAt});e.status="En attente AQ"}
  else{const d=makeDev(e);d.status="En attente de décision AQ";d.aqReview={decision:null,status:"En attente",submittedAt:createdAt};d.initialClassification=e.initialClassification;Object.assign(d,{deviationSource:e.deviationSource||"Constat",processStep:e.processStep,expectedSituation:e.expectedSituation,observedSituation:e.observedSituation,deviationNature:e.deviationNature,requirementReference:e.requirementReference,immediateMeasures:e.immediateMeasures,potentialImpact:e.potentialImpact,attachments:e.attachments});db.deviations.push(d);e.deviationId=d.id;e.status="Déviation soumise — en attente AQ"}
  save("EVENT_DECLARED",e.number);localStorage.removeItem(draftKey);alert("Déclaration enregistrée : "+e.number);nav(root,orientation==="incident"?"incidents":"deviations");
 };
}
function aqDecision(id,choice,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const e=db.events.find(x=>x.id===i.eventId);if(!e||!canAccessEventRecord(e))return;
 if(choice==="info"){
  const request=prompt("Informations complémentaires demandées au déclarant :");
  if(!request?.trim())return;
  i.status="Complément demandé au déclarant";i.complementRequests??=[];
  i.complementRequests.push({request:request.trim(),requestedAt:new Date().toISOString(),requestedBy:currentActor()});
  e.status="Complément demandé";save("AQ_INCIDENT_COMPLEMENT_REQUESTED",i.number);render(root,"incidents");return;
 }
 if(choice==="no"){
  const reason=prompt("Justification AQ de la conclusion non-déviation (obligatoire) :");
  if(!reason?.trim())return;
  i.status="Clôture proposée — approbation requise";
  i.aqDecision={decision:"Non-déviation",reason:reason.trim(),at:new Date().toISOString(),by:currentActor()};
  e.status="Non-déviation — clôture à approuver";
 }else if(i.deviationId){
  const d=db.deviations.find(x=>x.id===i.deviationId&&canAccessDeviationRecord(x));if(!d)return;
  d.status="À compléter par AQ";
  d.aqAcceptedAt=new Date().toISOString();d.aqAcceptedBy=currentActor();d.aqAcceptanceRationale="Déviation confirmée après évaluation AQ de l’incident.";
  d.aqReview={decision:"Déviation confirmée",at:d.aqAcceptedAt,by:currentActor(),rationale:d.aqAcceptanceRationale};
  i.status="Déviation confirmée — dossier en cours";
  i.aqDecision={decision:"Déviation confirmée",at:new Date().toISOString(),by:"AQ"};
  e.status="Déviation confirmée";
 }else{
  const d=makeDev(e);d.aqAcceptedAt=new Date().toISOString();d.aqAcceptedBy=currentActor();d.aqAcceptanceRationale="Déviation confirmée après évaluation AQ de l’incident.";d.status="À compléter par le déclarant";d.reporter=e.reporter||"Déclarant de l’événement";d.reporterId=e.reporterId||null;d.initialClassification=e.initialClassification||"À déterminer";d.affectedElement=e.affectedElement||"";
  d.requestedCompletion={requestedAt:new Date().toISOString(),requestedBy:"AQ",status:"En attente"};
  d.completion={description:e.description,affectedElement:e.affectedElement||""};
  db.deviations.push(d);i.deviationId=d.id;i.status="Demande envoyée au déclarant";
  i.aqDecision={decision:"Déviation",at:new Date().toISOString(),by:"AQ"};
  e.deviationId=d.id;e.status="Requalifié en déviation — complétion demandée";
 }
 save("AQ_INCIDENT_DECISION",i.number);render(root,"incidents");
}
function completeIncidentRequest(id,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const d=db.deviations.find(x=>x.id===i.deviationId&&canAccessDeviationRecord(x)),e=db.events.find(x=>x.id===i.eventId);if(!e||!canAccessEventRecord(e)||(i.deviationId&&!d))return;
 const current=d?.completion||{description:e.description,affectedElement:e.affectedElement||""};
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" aria-label="Fermer">×</button><span class="dv-kicker">COMPLÉMENT DU DÉCLARANT</span><h2>'+esc(i.number)+'</h2><p class="dv-muted">Événement source : '+esc(i.eventNumber)+' · Les données initiales sont conservées.</p><form id="dv-completion-form" class="dv-form"><label class="dv-block-label">Description détaillée *<textarea name="description" rows="5" required minlength="10">'+esc(current.description||"")+'</textarea></label><label class="dv-block-label">Élément concerné<input name="affectedElement" value="'+esc(current.affectedElement||"")+'"></label><label class="dv-block-label">Réponse aux demandes AQ<textarea name="response" rows="3"></textarea></label><div class="dv-form-actions"><button type="submit" class="dv-btn dv-btn-primary">Transmettre à AQ</button></div></form></div>';
 root.append(dialog);dialog.showModal();$("#dv-deviation-report-pdf",dialog).onclick=()=>deviationReportPDF(d,root);$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 $("#dv-completion-form",dialog).onsubmit=ev=>{
  ev.preventDefault();ev.stopPropagation();const fd=new FormData(ev.currentTarget),description=String(fd.get("description")||"").trim();
  if(description.length<10){alert("La description doit contenir au moins 10 caractères.");return}
  const completion={description,affectedElement:String(fd.get("affectedElement")||"").trim(),response:String(fd.get("response")||"").trim(),submittedAt:new Date().toISOString(),submittedBy:currentActor()};
  if(d){d.completion=completion;d.affectedElement=completion.affectedElement;d.description=completion.description;d.status="Complétée par le déclarant — en attente AQ";i.status="Complément reçu — en attente AQ"}
  else{i.reporterResponse=completion;i.status="Complément reçu — en attente AQ"}
  e.status="Complément transmis à AQ";save("INCIDENT_REPORTER_COMPLEMENT_SUBMITTED",i.number);dialog.close();render(root,"incidents");
 };
}
function approveIncidentClosure(id,root){
 const i=db.incidents.find(x=>x.id===id);if(!i)return;
 const sourceEvent=db.events.find(e=>e.id===i.eventId);if(!sourceEvent||!canAccessEventRecord(sourceEvent))return;
 const reason=prompt("Commentaire de l’approbateur AQ pour autoriser la clôture :");if(!reason?.trim())return;
 i.status="Clôturé — non-déviation";i.closureApproval={approvedAt:new Date().toISOString(),approvedBy:currentActor(),comment:reason.trim()};
 const e=db.events.find(x=>x.id===i.eventId);if(e)e.status="Clôturé — non-déviation";
 save("INCIDENT_CLOSURE_APPROVED",i.number);render(root,"incidents");
}

function organizeDeviationSections(dialog){
 const detailRoot=dialog.querySelector(".dv-detail");
 if(!detailRoot||detailRoot.querySelector(".dv-detail-layout"))return;
 const children=[...detailRoot.children];
 const firstHeading=children.findIndex(node=>node.tagName==="H3");
 if(firstHeading<0)return;
 const intro=document.createElement("div");
 intro.className="dv-detail-intro";
 children.slice(0,firstHeading).forEach(node=>intro.append(node));
 const layout=document.createElement("div");
 layout.className="dv-detail-layout";
 const sidebar=document.createElement("nav");
 sidebar.className="dv-detail-sidebar";
 sidebar.setAttribute("aria-label","Rubriques du dossier de déviation");
 const content=document.createElement("div");
 content.className="dv-detail-sections";
 const labels=[
  {title:"Identification et circonstances",icon:"01"},
  {title:"Description de la déviation",icon:"02"},
  {title:"Informations complémentaires",icon:"03"},
  {title:"Pièces justificatives",icon:"04"},
  {title:"Évaluation de risque",icon:"05"},
  {title:"Actions immédiates",icon:"06"},
  {title:"Évaluation d’impact",icon:"07"},
  {title:"Investigation et causes",icon:"08"},
  {title:"Vérification de l’efficacité",icon:"09"}
 ];
 let current=null,index=-1;
 for(const node of children.slice(firstHeading)){
  if(node.tagName==="HR")continue;
  if(node.tagName==="H3"&&node.textContent.toLowerCase().includes("causes et conclusion")){
   const subheading=document.createElement("h4");
   subheading.textContent="Causes et conclusion de l’investigation";
   node.replaceWith(subheading);
   current.append(subheading);
   continue;
  }
  if(node.tagName==="H3"){
   index++;
   current=document.createElement("section");
   current.className="dv-detail-section"+(index===0?" active":"");
   current.id="dv-detail-section-"+index;
   current.setAttribute("aria-labelledby",current.id+"-title");
   node.id=current.id+"-title";
   current.append(node);
   content.append(current);
   const button=document.createElement("button");
   button.type="button";
   button.className="dv-detail-tab"+(index===0?" active":"");
   button.dataset.section=index;
   button.innerHTML='<span>'+labels[index].icon+'</span><b>'+labels[index].title+'</b>';
   button.setAttribute("aria-controls",current.id);
   button.setAttribute("aria-current",index===0?"step":"false");
   sidebar.append(button);
  }else if(current){
   current.append(node);
  }
 }
 const headings=[...content.querySelectorAll(".dv-detail-section h3")];
 headings.forEach((heading,i)=>{const label=labels[i];if(label)heading.textContent=label.title});
 layout.append(sidebar,content);
 detailRoot.append(intro,layout);
 sidebar.addEventListener("click",event=>{
  const button=event.target.closest("[data-section]");
  if(!button)return;
  const selected=button.dataset.section;
  sidebar.querySelectorAll(".dv-detail-tab").forEach(tab=>{
   const active=tab===button;
   tab.classList.toggle("active",active);
   tab.setAttribute("aria-current",active?"step":"false");
  });
  content.querySelectorAll(".dv-detail-section").forEach(section=>{
   section.classList.toggle("active",section.id==="dv-detail-section-"+selected);
  });
 });
}


const approvalLabels=Object.fromEntries(DEVIATION_APPROVAL_SECTIONS.map(x=>[x.key,x.label]));
function renderApprovalPanel(host,d,key){
 const record=d.approvals?.[key],inherited=isSectionApproved(d,key),status=inherited?"Approuvée":(record?.status||((key==="risk"&&!d.riskValidated)?"Validation AQ du risque requise":(key==="impact"&&!d.impactAssessment?.approval&&!d.impactValidated)?"Approbation AQ de l’impact requise":"Non soumis"));
 const statusClass=status==="Approuvée"?"success":status==="En attente AQ"?"review":status==="Rejetée"||status==="Complément requis"?"failure":"neutral";
 const pending=status==="En attente AQ";
 host.innerHTML='<div class="dv-approval-panel"><div><b>Approbation AQ · '+esc(approvalLabels[key]||key)+'</b><span class="dv-approval-status '+statusClass+'">'+esc(status)+'</span>'+(record?.submittedBy?'<small>Soumis par '+esc(record.submittedBy)+' · '+esc(dateLabel(record.submittedAt))+'</small>':'')+(record?.decision?'<p>'+esc(record.decision.decision)+' par '+esc(record.decision.by)+' · '+esc(record.decision.comment)+'</p>':'')+'</div><div class="dv-approval-actions">'+(pending?'<label class="dv-approval-comment-label">Commentaire AQ (obligatoire pour une décision)<textarea data-section-comment rows="2" placeholder="Commentaire de décision AQ"></textarea></label><button type="button" class="dv-btn dv-btn-small dv-btn-primary" data-section-decision="Approuvée">Approuver AQ</button><button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-section-decision="Rejetée">Rejeter</button><button type="button" class="dv-btn dv-btn-small" data-section-decision="Complément requis">Demander un complément</button>':status==="Approuvée"?'<span class="dv-muted">Rubrique approuvée</span>':(key==="risk"||key==="impact")?'<span class="dv-muted">Utilise le contrôle AQ de cette rubrique ci-dessus.</span>':'<button type="button" class="dv-btn dv-btn-small dv-btn-secondary" data-section-submit="'+key+'">Soumettre à l’approbation AQ</button>')+'</div><p class="dv-form-feedback" data-approval-feedback role="status" aria-live="polite"></p></div>';
}
function refreshClosureHost(dialog,d){
 const box=dialog?.querySelector(".dv-closure-box");if(!box)return;
 const check=canCloseDeviation(d),p=box.querySelector("p"),button=box.querySelector("#dv-close-deviation"),status=box.querySelector(".dv-approval-status");
 if(p)p.textContent=check.allowed?"Toutes les rubriques disposent d’une approbation AQ.":"Approbations AQ requises : "+check.missing.join(" · ");
 if(button)button.disabled=!check.allowed||d.status==="Clôturée";
 if(status)status.textContent=d.status;
}
function bindApprovalPanel(host,d,key){
 renderApprovalPanel(host,d,key);
 refreshClosureHost(host.closest("dialog"),d);
 host.onclick=ev=>{
  const submit=ev.target.closest("[data-section-submit]"),decision=ev.target.closest("[data-section-decision]");
  const feedback=host.querySelector("[data-approval-feedback]");
  try{
   if(submit){
    Object.assign(d,submitSectionApproval(d,key,{actor:currentActor()}));
    save("SECTION_SUBMITTED_FOR_AQ",d.number+" / "+approvalLabels[key]);
    renderApprovalPanel(host,d,key);refreshClosureHost(host.closest("dialog"),d);
    const next=host.querySelector("[data-approval-feedback]");if(next)next.textContent="Rubrique soumise à l’approbation AQ.";
   }else if(decision){
    const comment=String(host.querySelector("[data-section-comment]")?.value||"").trim();
    if(!comment){if(feedback)feedback.textContent="Saisis le commentaire de décision AQ.";return}
    Object.assign(d,decideSectionApproval(d,key,{decision:decision.dataset.sectionDecision,approver:currentActor(),comment}));
    save("SECTION_AQ_DECISION",d.number+" / "+approvalLabels[key]+" / "+decision.dataset.sectionDecision);
    renderApprovalPanel(host,d,key);refreshClosureHost(host.closest("dialog"),d);
    const next=host.querySelector("[data-approval-feedback]");if(next)next.textContent="Décision AQ enregistrée.";
   }
  }catch(error){if(feedback)feedback.textContent=error.message}
 };
}
function dashboardMarkup(){
 const scoped={events:visibleEvents(),incidents:visibleIncidents(),deviations:visibleDeviations()};
 const data=buildDashboard(scoped);
 const pct=n=>Math.max(0,Math.min(100,Number(n)||0));
 const monthlyRows=data.monthly.map(m=>'<tr><td><b>'+esc(m.month)+'</b></td><td>'+m.total+'</td><td>'+m.classifications.Mineure.toFixed(1)+' %</td><td>'+m.classifications.Majeure.toFixed(1)+' %</td><td>'+m.classifications.Critique.toFixed(1)+' %</td><td>'+m.closureRate.toFixed(1)+' %</td></tr>');
 const causeRows=data.fiveMLabels.map(k=>{const x=data.causes5M[k];return '<tr><td>'+esc(k)+'</td><td>'+x.count+'</td><td><div class="dv-metric-bar"><span style="width:'+pct(x.rate)+'%"></span></div><small>'+x.rate.toFixed(1)+' %</small></td></tr>'});
 const classificationRows=data.classificationLabels.map(k=>'<tr><td>'+esc(k)+'</td><td>'+data.severity[k]+'</td></tr>');
 const monthChart=data.monthly.map(m=>'<div class="dv-month-bar"><span>'+esc(m.month)+'</span><i><b style="height:'+pct(data.monthly.length?m.total/Math.max(1,...data.monthly.map(x=>x.total))*100:0)+'%"></b></i><strong>'+m.total+'</strong></div>').join("");
 return '<div class="dv-title"><div><span class="dv-kicker">TABLEAU DE BORD</span><h2>Suivi des déviations</h2><p>Indicateurs calculés à partir des dossiers enregistrés.</p></div><button class="dv-btn dv-btn-primary" data-page-go="declare">＋ Nouvelle déclaration</button></div><div class="dv-stats"><article><span>Déviations enregistrées</span><b>'+scoped.deviations.length+'</b><small>Sur l’ensemble des dossiers</small></article><article><span>Déviations ouvertes</span><b>'+data.kpis.deviationsOpen+'</b><small>Dossiers non clôturés</small></article><article><span>Déviations clôturées</span><b>'+data.kpis.closed+'</b><small>Statut clôturé</small></article><article><span>Taux de clôture</span><b>'+data.kpis.closureRate.toFixed(1)+' %</b><small>Clôturées / enregistrées</small></article></div><div class="dv-dashboard-grid">'+card("Nombre de déviations par mois",'<div class="dv-month-chart">'+(monthChart||'<p class="dv-empty">Aucune donnée mensuelle disponible.</p>')+'</div>')+card("Classification finale par mois",table(["Mois","Total","Mineure","Majeure","Critique","Taux de clôture"],monthlyRows))+card("Nature des causes · 5M",table(["Famille 5M","Occurrences","Part"],causeRows))+card("Répartition globale par classification",table(["Classification finale","Nombre"],classificationRows))+'</div><p class="dv-muted">Le taux de clôture global correspond au nombre de déviations au statut « Clôturée » divisé par le nombre total de déviations. La répartition 5M est calculée à partir des familles renseignées dans les éléments d’investigation.</p>';
}

function openProductDialog(productName,companyId,root){
 const rows=getProductDeviationLots(visibleDeviations(),companyId,productName);
 const dialog=document.createElement("dialog");dialog.className="dv-dialog dv-product-dialog";
 const body=rows.length?rows.map(row=>'<tr><td><b>'+esc(row.lot)+'</b></td><td>'+row.deviations.map(item=>'<button type="button" class="dv-product-deviation-link" data-product-deviation="'+esc(item.id)+'">'+esc(item.number)+'</button>').join(" · ")+'</td></tr>').join(""):'<tr><td colspan="2">Aucun lot ou dossier de déviation associé à ce produit.</td></tr>';
 dialog.innerHTML='<div class="dv-dialog-inner"><button type="button" class="dv-close" aria-label="Fermer">×</button><div class="dv-detail"><span class="dv-kicker">RÉFÉRENTIEL PRODUITS · DEVI</span><h2>'+esc(productName)+'</h2><p class="dv-muted">Entreprise : '+esc(coreContext()?.company?.name||"Entreprise associée")+'</p><div class="dv-table-wrap"><table><thead><tr><th>Numéro de lot</th><th>Déviations associées</th></tr></thead><tbody>'+body+'</tbody></table></div><p class="dv-muted">Les références de déviation ouvrent directement le dossier correspondant.</p></div></div>';
 root.append(dialog);dialog.showModal();dialog.querySelector(".dv-close").onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 dialog.onclick=event=>{const button=event.target.closest("[data-product-deviation]");if(!button)return;const deviationId=button.dataset.productDeviation;dialog.close();detail(deviationId,root)};
}
function detail(id,root){
 const d=db.deviations.find(x=>x.id===id&&canAccessDeviationRecord(x));if(!d)return;
 // Les sauvegardes réalisées depuis cette fenêtre sont historisées dans ce dossier.
 activeDeviationAuditId=d.id;d.history=Array.isArray(d.history)?d.history:[];d.notes=Array.isArray(d.notes)?d.notes:[];
 const opts=k=>db.grid.scales[k].map(x=>'<option value="'+x.value+'">'+x.value+' — '+esc(x.label)+' : '+esc(x.criterion)+'</option>').join("");
 const detailField=(label,value)=>'<div class="dv-detail-info-field"><b>'+esc(label)+'</b><p>'+esc(value===0?0:(value||"Non renseigné"))+'</p></div>';
 const editValue=(value)=>esc(value??"");
 const editDate=(value)=>{const raw=String(value||"");return raw?raw.slice(0,16):""};
 const editInput=(label,name,value,type="text",attrs="")=>'<label>'+esc(label)+'<input data-declaration-edit="'+name+'" type="'+type+'" value="'+editValue(value)+'" '+attrs+'></label>';
 const editArea=(label,name,value,rows=3,attrs="")=>'<label>'+esc(label)+'<textarea data-declaration-edit="'+name+'" rows="'+rows+'" '+attrs+'>'+editValue(value)+'</textarea></label>';
 const editSelect=(label,name,value,choices)=>'<label>'+esc(label)+'<select data-declaration-edit="'+name+'">'+choices.map(item=>'<option value="'+esc(item)+'"'+(String(value??"")===item?' selected':'')+'>'+esc(item||"Sélectionner")+'</option>').join("")+'</select></label>';
 const deviationSources=["Constat","Résultat OOS","Résultat OOT","Réclamation client","Audit","Autre"];
 const natureChoices=["","Écart aux BPF","Écart à une procédure / instruction","Écart au procédé","Écart documentaire","Écart équipement / utilités","Écart contrôle qualité","Écart environnemental","Autre"];
 const declarationSections=
  '<h3>Identification et circonstances</h3><div class="dv-detail-edit-grid">'+
  editInput("Date et heure de détection","observedAt",editDate(d.observedAt||d.detectedAt),"datetime-local","required")+
  editSelect("Source de la déviation","deviationSource",d.deviationSource||d.source||"Constat",deviationSources)+
  editSelect("Type de déviation","type",d.type||"",DEVIATION_TYPES)+
  editInput("Étape du processus concernée","processStep",d.processStep)+
  editInput("Produit / désignation","designation",d.designation||d.product)+
  editInput("Lot(s) concerné(s)","lots",d.lots||d.lot)+
  editInput("Élément concerné","affectedElement",d.affectedElement)+
  '<div class="dv-detail-info-field"><b>Déclarant</b><p>'+esc(d.reporter||d.declarantName||"Non renseigné")+'</p><small>Identité historique en lecture seule.</small></div>'+
  '</div>'+
  '<h3>Description de la déviation</h3><div class="dv-detail-edit-grid">'+
  editArea("Description factuelle","description",d.description,4,"required minlength=10")+
  editArea("Situation attendue","expectedSituation",d.expectedSituation)+
  editArea("Situation constatée","observedSituation",d.observedSituation)+
  '</div>'+
  '<h3>Informations complémentaires</h3><div class="dv-detail-edit-grid">'+
  editSelect("Nature de la déviation","deviationNature",d.deviationNature||"",natureChoices)+
  editSelect("Classification initiale","initialClassification",d.initialClassification||"À déterminer",["À déterminer","Mineure","Majeure","Critique"])+
  editInput("Exigence / procédure non respectée","requirementReference",d.requirementReference)+
  editInput("Référence documentaire","documentReference",d.documentReference)+
  editArea("Mesures immédiates déjà prises","immediateMeasures",d.immediateMeasures)+
  editArea("Impact potentiel identifié","potentialImpact",d.potentialImpact)+
  editInput("Quantité impactée","impactedQuantity",d.impactedQuantity??"","number",'min="0" step="any"')+
  editInput("Unité de quantité","impactedUnit",d.impactedUnit)+
  '</div>'+
  '<h3>Pièces justificatives</h3><div class="dv-detail-attachments" id="dv-declaration-attachments">'+
  '<ul data-attachment-list></ul>'+
  '<label class="dv-attachment-add">Ajouter des pièces justificatives<input id="dv-declaration-file-input" type="file" multiple accept=".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png,.txt"></label>'+
  '<p class="dv-muted">Le prototype conserve uniquement les métadonnées (nom, format et taille), pas le contenu binaire des fichiers.</p></div>'+
  '<div class="dv-declaration-edit-actions"><button type="button" class="dv-btn dv-btn-primary" id="dv-declaration-edit-save" '+(getDeviationStatus(d)==="Clôturée"?'disabled':'')+'>Enregistrer les modifications</button><span class="dv-form-feedback" id="dv-declaration-edit-feedback" role="status" aria-live="polite">'+(getDeviationStatus(d)==="Clôturée"?"Dossier clôturé : modification directe désactivée.":"Les modifications seront historisées et pourront invalider les approbations AQ concernées.")+'</span></div>';
 const dialog=document.createElement("dialog");dialog.className="dv-dialog";
 // L'évaluation et l’approbation AQ sont deux opérations séparées :
 // l’auteur de la cotation documente G/O/D, puis une validation distincte est requise.
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" aria-label="Fermer">×</button><div class="dv-detail"><span class="dv-kicker">DOSSIER DE DÉVIATION</span><h2>'+esc(d.number)+'</h2><p>'+esc(d.description)+'</p><p class="dv-muted">Élément concerné : '+esc(d.affectedElement||"Non précisé")+' · Classification initiale : '+esc(d.initialClassification||"À déterminer")+' · Acceptation AQ : '+esc(dateLabel(d.aqAcceptedAt))+'</p><div class="dv-callout"><b>Classification finale</b><p>'+esc(d.riskValidated?(d.finalClassification||d.risk?.severity||"À déterminer"):"En attente de validation AQ du risque")+'</p><small>La classe finale est déterminée par le NPR G × O × D après validation AQ.</small></div>'+declarationSections+'<h3>Évaluation G × O × D</h3><p class="dv-muted">G : gravité · O : occurrence · D : difficulté de détection. Une valeur D élevée signifie que l’anomalie est plus difficile à détecter.</p><div class="dv-detail-grid"><label>Gravité G<select id="dv-g">'+opts("G")+'</select></label><label>Occurrence O<select id="dv-o">'+opts("O")+'</select></label><label>Détectabilité D<select id="dv-d">'+opts("D")+'</select></label></div><input type="hidden" id="dv-risk-author"><p class="dv-muted">Chaque option de cotation contient directement son critère justificatif. Aucune justification séparée n’est à sélectionner ou à saisir.</p><div id="dv-result" class="dv-risk-result">Cotation à calculer</div><button class="dv-btn dv-btn-primary" id="dv-risk-save">Enregistrer l’évaluation du risque</button><div id="dv-risk-approval" class="dv-callout"></div><hr><h3>Actions immédiates</h3><p class="dv-muted">Actions prises sans délai pour maîtriser la situation. Plusieurs actions peuvent être enregistrées séparément.</p><div id="dv-containment-summary" class="dv-containment-summary" aria-live="polite"></div><form id="dv-containment-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type">'+CONTAINMENT_TYPES.map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>Responsable<input name="ownerSearch" list="dv-company-users" placeholder="Rechercher un utilisateur…" required><datalist id="dv-company-users">'+userOptions()+'</datalist></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description de l’action (facultative)<input name="description" placeholder="Précision utile sur l’action immédiate"></label></div><button class="dv-btn dv-btn-primary">Ajouter l’action immédiate</button></form><div id="dv-containment-list"></div><hr><h3>Évaluation d’impact</h3><p class="dv-muted">Chaque domaine doit être qualifié. « À déterminer » reste distinct de « Aucun impact ». Toute décision de disposition de lot doit être justifiée et approuvée selon les habilitations applicables ; cette interface ne libère aucun lot automatiquement.</p><div id="dv-impact-fields" class="dv-form-grid">'+IMPACT_DOMAINS.map(domain=>{const entry=d.impactAssessment?.domains?.[domain.id]||{};return '<label class="dv-span-2">'+esc(domain.label)+'<select data-impact-status="'+domain.id+'">'+IMPACT_STATUSES.map(status=>'<option'+(entry.status===status?' selected':'')+'>'+status+'</option>').join("")+'</select><textarea data-impact-comment="'+domain.id+'" rows="2" placeholder="Commentaire / justification">'+esc(entry.comment||"")+'</textarea></label>'}).join("")+'</div><label>Conclusion générale AQ<textarea id="dv-impact-rationale" rows="3">'+esc(d.impactAssessment?.rationale||"")+'</textarea></label><label>Évaluateur AQ<input id="dv-impact-author" value="'+esc(d.impactAssessment?.assessedBy||"")+'"></label><button class="dv-btn dv-btn-primary" id="dv-impact-save">Enregistrer l’évaluation d’impact</button><div id="dv-impact-approval" class="dv-callout"></div><hr><h3>Investigation structurée</h3><p class="dv-muted">Outils de collecte et de structuration des hypothèses. Aucun outil ne confirme automatiquement une cause racine.</p><div id="dv-investigation-workspaces" class="dv-investigation-workspaces"></div><form id="dv-investigation-create" class="dv-form"><div class="dv-form-grid"><label>Méthode d’investigation<select name="methodId">'+INVESTIGATION_METHODS.map(m=>'<option value="'+m.id+'">'+m.label+'</option>').join("")+'</select></label><input type="hidden" name="createdBy"></div><button class="dv-btn dv-btn-primary" type="button" id="dv-investigation-create-btn">＋ Créer un autre espace d’investigation</button><p id="dv-investigation-create-feedback" class="dv-form-feedback" role="status" aria-live="polite"></p></form><hr><h3>Causes et conclusion de l’investigation</h3><p class="dv-muted">Une hypothèse reste potentielle tant qu’elle n’est pas étayée. Plusieurs causes racines et contributives peuvent être confirmées si chacune dispose de preuves et d’une justification.</p><div id="dv-causes-list"></div><form id="dv-cause-form" class="dv-form"><div class="dv-form-grid"><label>Type<select name="type">'+CAUSE_TYPES.map(x=>'<option>'+x+'</option>').join("")+'</select></label><label>Cause / hypothèse<input name="description" required></label></div><button class="dv-btn dv-btn-primary">Ajouter une cause potentielle</button></form><label>Conclusion RCA<textarea id="dv-rca-conclusion" rows="3">'+esc(d.rcaConclusion?.conclusion||"")+'</textarea></label><input type="hidden" id="dv-rca-author"><button type="button" class="dv-btn dv-btn-secondary" id="dv-rca-save">Enregistrer la conclusion RCA</button><hr><hr><h3>Vérification de l’efficacité</h3><p class="dv-muted">Contrôle distinct de l’exécution : critères, période d’observation et résultats doivent être documentés.</p><div id="dv-effectiveness-list"></div><form id="dv-effectiveness-form" class="dv-form"><div class="dv-form-grid"><label>Action terminée<select name="actionId"><option value="">Sélectionner une action terminée</option></select></label><label>Méthode<select name="method"><option>Revue documentaire</option><option>Observation terrain</option><option>Contrôle / essai</option><option>Analyse de tendance</option><option>Audit ciblé</option><option>Autre</option></select></label><label>Critères<input name="criteria" required></label><label>Période d’observation<input name="observationPeriod" required></label><label>Opérations observées<input name="operationsObserved" type="number" min="1" required></label><label>Résultat attendu<input name="expectedResult" required></label><label>Résultat observé<input name="observedResult" required></label><label>Responsable<input name="owner" required></label></div><button class="dv-btn dv-btn-primary">Enregistrer le contrôle</button></form><!-- Le plan d’action est désormais accessible depuis le registre des déviations. --><form id="dv-action-form" class="dv-form" hidden><div class="dv-form-grid"><label>Type<select name="type"><option>Correction</option><option>Corrective</option><option>Préventive</option><option>Confinement</option></select></label><label>Responsable<input name="owner" required></label><label>Échéance<input name="dueDate" type="date" required></label><label class="dv-span-2">Description<input name="description" required></label></div><button class="dv-btn dv-btn-primary">Ajouter</button></form><p class="dv-muted">Actions enregistrées : '+(d.actions||[]).length+'</p></div></div>';
 dialog.querySelector(".dv-detail h2")?.insertAdjacentHTML("afterend",'<button type="button" class="dv-btn dv-btn-primary dv-deviation-report-button" id="dv-deviation-report-pdf">Générer le rapport de déviation PDF</button>');

 // Édition des quatre rubriques déclaratives, avec historisation et invalidation des approbations dépendantes.
 const declarationEditFeedback=$("#dv-declaration-edit-feedback",dialog);
 const attachmentList=dialog.querySelector("[data-attachment-list]");
 let pendingAttachments=structuredClone(d.attachments||[]);
 const renderEditableAttachments=()=>{
  if(!attachmentList)return;
  attachmentList.innerHTML=pendingAttachments.length?pendingAttachments.map((file,index)=>'<li><div><b>'+esc(file.name||"Fichier")+'</b><span>'+esc(file.type||"Type non précisé")+' · '+(Number.isFinite(Number(file.size))?Math.ceil(Number(file.size)/1024)+" Ko":"Taille non précisée")+'</span></div><button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-remove-attachment="'+index+'">Retirer</button></li>').join(""):'<li class="dv-muted">Aucune pièce justificative enregistrée.</li>';
 };
 renderEditableAttachments();
 dialog.querySelector("#dv-declaration-attachments")?.addEventListener("click",event=>{
  const remove=event.target.closest("[data-remove-attachment]");if(!remove)return;
  const index=Number(remove.dataset.removeAttachment);if(!Number.isInteger(index))return;
  pendingAttachments.splice(index,1);renderEditableAttachments();
  if(declarationEditFeedback)declarationEditFeedback.textContent="Pièce retirée de la liste. Clique sur « Enregistrer les modifications » pour confirmer.";
 });
 dialog.querySelector("#dv-declaration-file-input")?.addEventListener("change",event=>{
  [...event.target.files||[]].forEach(file=>pendingAttachments.push({name:file.name,type:file.type||"Type non renseigné",size:file.size,lastModified:file.lastModified}));
  renderEditableAttachments();event.target.value="";
  if(declarationEditFeedback)declarationEditFeedback.textContent="Métadonnées ajoutées. Clique sur « Enregistrer les modifications » pour confirmer.";
 });
 dialog.querySelector("#dv-declaration-edit-save")?.addEventListener("click",()=>{
  if(getDeviationStatus(d)==="Clôturée"){if(declarationEditFeedback)declarationEditFeedback.textContent="Un dossier clôturé ne peut pas être modifié directement.";return}
  const fields=[...dialog.querySelectorAll("[data-declaration-edit]")],values=Object.fromEntries(fields.map(field=>[field.dataset.declarationEdit,String(field.value??"").trim()]));
  if(!values.observedAt||!values.deviationSource||!values.description||values.description.length<10){
   if(declarationEditFeedback)declarationEditFeedback.textContent="Renseigne la date, la source et une description factuelle d’au moins 10 caractères.";
   const missing=fields.find(field=>field.required&&!String(field.value||"").trim()||(field.minLength>0&&String(field.value||"").trim().length<field.minLength));
   missing?.focus();return;
  }
  const before={observedAt:d.observedAt,deviationSource:d.deviationSource,type:d.type,processStep:d.processStep,designation:d.designation,product:d.product,lots:d.lots,affectedElement:d.affectedElement,description:d.description,expectedSituation:d.expectedSituation,observedSituation:d.observedSituation,deviationNature:d.deviationNature,initialClassification:d.initialClassification,requirementReference:d.requirementReference,documentReference:d.documentReference,immediateMeasures:d.immediateMeasures,potentialImpact:d.potentialImpact,impactedQuantity:d.impactedQuantity,impactedUnit:d.impactedUnit};
  const changedBefore=JSON.stringify(before);
  Object.assign(d,{
   observedAt:values.observedAt,deviationSource:values.deviationSource,source:values.deviationSource,type:values.type,
   processStep:values.processStep,designation:values.designation,product:values.designation,lots:values.lots,
   affectedElement:values.affectedElement,description:values.description,expectedSituation:values.expectedSituation,
   observedSituation:values.observedSituation,deviationNature:values.deviationNature,
   initialClassification:values.initialClassification,requirementReference:values.requirementReference,
   documentReference:values.documentReference,immediateMeasures:values.immediateMeasures,
   potentialImpact:values.potentialImpact,impactedQuantity:values.impactedQuantity===""?"":Number(values.impactedQuantity),
   impactedUnit:values.impactedUnit,updatedAt:new Date().toISOString()
  });
  const changed=changedBefore!==JSON.stringify({observedAt:d.observedAt,deviationSource:d.deviationSource,type:d.type,processStep:d.processStep,designation:d.designation,product:d.product,lots:d.lots,affectedElement:d.affectedElement,description:d.description,expectedSituation:d.expectedSituation,observedSituation:d.observedSituation,deviationNature:d.deviationNature,initialClassification:d.initialClassification,requirementReference:d.requirementReference,documentReference:d.documentReference,immediateMeasures:d.immediateMeasures,potentialImpact:d.potentialImpact,impactedQuantity:d.impactedQuantity,impactedUnit:d.impactedUnit});
  const attachmentsChanged=JSON.stringify(pendingAttachments)!==JSON.stringify(d.attachments||[]);
  if(!changed&&!attachmentsChanged){if(declarationEditFeedback)declarationEditFeedback.textContent="Aucune modification à enregistrer.";return}
  if(attachmentsChanged)d.attachments=structuredClone(pendingAttachments);
  const reason="Modification des rubriques déclaratives"+(changed?" et champs : "+Object.keys(before).filter(key=>String(before[key]??"")!==String(d[key]??"")).join(", "):"")+(attachmentsChanged?" · pièces justificatives":"");
  for(const key of ["risk","containment","impact","investigation","effectiveness","actionPlan"])Object.assign(d,invalidateSectionApproval(d,key,{actor:currentActor(),reason}));
  d.riskValidated=false;d.impactValidated=false;
  d.history??=[];d.history.push({id:crypto.randomUUID(),type:"DECLARATION_DETAILS_UPDATED",detail:reason,actor:currentActor(),at:new Date().toISOString()});
  save("DECLARATION_DETAILS_UPDATED",d.number+" · "+reason);
  if(declarationEditFeedback)declarationEditFeedback.textContent="Modifications enregistrées. Les validations AQ dépendantes doivent être réexaminées.";
  const intro=dialog.querySelector(".dv-detail-intro");
  if(intro){const first=intro.querySelector("p");if(first)first.textContent=d.description||""}
  const classification=dialog.querySelector(".dv-callout p");if(classification)classification.textContent="En attente de validation AQ du risque";
  refreshClosureHost(dialog,d);renderEditableAttachments();
 });
 organizeDeviationSections(dialog);
 const sectionKeys=["risk","containment","impact","investigation","effectiveness"];
 dialog.querySelectorAll(".dv-detail-section").forEach((section,index)=>{const key=sectionKeys[index-4];if(!key)return;const panel=document.createElement("div");panel.className="dv-section-approval-host";section.append(panel);bindApprovalPanel(panel,d,key);});
 const closureHost=document.createElement("section");closureHost.className="dv-closure-box";const closureCheck=canCloseDeviation(d);
 closureHost.innerHTML='<h3>Clôture de la déviation</h3><p class="dv-muted">'+(closureCheck.allowed?'Toutes les rubriques disposent d’une approbation AQ.':'Approbations AQ requises : '+esc(closureCheck.missing.join(" · ")))+'</p><button type="button" class="dv-btn dv-btn-primary" id="dv-close-deviation" '+(!closureCheck.allowed||getDeviationStatus(d)==="Clôturée"||["Annulée","Refusée"].includes(getDeviationStatus(d))?'disabled':'')+'>Clôturer la déviation</button><span class="dv-approval-status">'+esc(getDeviationStatus(d))+'</span>';
 dialog.querySelector(".dv-detail").append(closureHost);refreshClosureHost(dialog,d);
 $("#dv-close-deviation",dialog).onclick=()=>{const check=canCloseDeviation(d);if(!check.allowed){alert("Clôture impossible. Approbations AQ manquantes : "+check.missing.join(", "));return}const comment=prompt("Justification AQ de clôture :");if(!comment?.trim())return;try{Object.assign(d,closeDeviation(d,{actor:currentActor(),comment}));d.deviationStatus="Clôturée";d.deviationStatusChangedAt=d.closure?.closedAt||new Date().toISOString();d.deviationStatusChangedBy=currentActor();d.deviationStatusReason=comment;d.statusHistory??=[];d.statusHistory.push({status:"Clôturée",at:d.deviationStatusChangedAt,actor:currentActor(),reason:comment});Object.assign(d,markCapaTransferred(d,{actor:currentActor(),at:d.deviationStatusChangedAt}));for(const action of d.actions||[]){const assigned=companyUsers().find(u=>(u.full_name||u.username)===action.owner||u.username===action.owner);if(assigned){action.ownerId=assigned.id;action.ownerEmail=assigned.professional_email||assigned.email||"";}}save("DEVIATION_CLOSED",d.number+" · transfert CAPA");dialog.close();render(root,"deviations");}catch(error){alert(error.message)}};
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>{if(activeDeviationAuditId===d.id)activeDeviationAuditId=null;dialog.remove()};
 const elogbookPanel=document.createElement("section");elogbookPanel.className="dv-elogbook-evidence";
 elogbookPanel.innerHTML='<hr><h3>Traçabilité E-Logbook</h3><p class="dv-muted">Consultation en lecture seule des opérations associées au produit et aux lots de cette déviation, sous réserve des habilitations des deux modules.</p><button type="button" class="dv-btn dv-btn-secondary" data-load-elogbook-evidence>Consulter les enregistrements E-Logbook</button><div class="dv-elogbook-results" aria-live="polite"></div>';
 dialog.querySelector(".dv-detail").append(elogbookPanel);
 elogbookPanel.querySelector("[data-load-elogbook-evidence]").onclick=()=>{
  const host=elogbookPanel.querySelector(".dv-elogbook-results");
  const bridge=window.QUALEXA_ELOGBOOK_DEVI;
  if(!bridge){host.innerHTML='<p class="dv-callout">Le service E-Logbook n’est pas disponible dans cette session.</p>';return}
  const result=bridge.queryDeviationEvidence({companyId:d.companyId,product:d.designation||d.product,lots:d.lots||[]});
  if(!result.allowed){host.innerHTML='<p class="dv-callout">'+esc(result.reason||"Accès refusé.")+'</p>';return}
  if(!result.entries.length){host.innerHTML='<p class="dv-empty">Aucun enregistrement E-Logbook visible ne correspond au produit et aux lots de cette déviation.</p>';return}
  host.innerHTML='<div class="dv-table-wrap"><table><thead><tr><th>Référence</th><th>Type d’opération</th><th>Produit</th><th>Lot</th><th>Date</th><th>Statut</th><th>Équipement</th></tr></thead><tbody>'+result.entries.map(entry=>'<tr><td><b>'+esc(entry.reference)+'</b></td><td>'+esc(entry.type)+'</td><td>'+esc(entry.product)+'</td><td>'+esc(entry.batch)+'</td><td>'+esc(dateLabel(entry.performedAt))+'</td><td>'+esc(entry.status)+'</td><td>'+esc(entry.equipment)+'</td></tr>').join("")+'</tbody></table></div>'+result.entries.map(entry=>'<details class="dv-elogbook-trace"><summary>Historique de traçabilité — '+esc(entry.reference)+' ('+entry.traceability.length+' événement(s))</summary>'+(entry.traceability.length?'<ol>'+entry.traceability.map(item=>'<li><b>'+esc(item.action)+'</b> · '+esc(dateLabel(item.at))+' · '+esc(item.actor)+(item.auditReference?' · '+esc(item.auditReference):'')+'<br>'+esc(item.summary)+(item.reason?'<br>Motif : '+esc(item.reason):'')+((item.oldValue!==null&&item.oldValue!==undefined)||(item.newValue!==null&&item.newValue!==undefined)?'<details><summary>Valeurs avant / après</summary><pre>'+esc(JSON.stringify({avant:item.oldValue,après:item.newValue},null,2))+'</pre></details>':'')+(item.hash?'<small>Empreinte audit : '+esc(item.hash)+'</small>':'')+'</li>').join("")+'</ol>':'<p class="dv-muted">Aucun événement d’audit associé disponible.</p>')+'</details>').join("");
 };

 const risk=()=>{const r=assessRisk({G:$("#dv-g",dialog).value,O:$("#dv-o",dialog).value,D:$("#dv-d",dialog).value},db.grid,{assessedBy:currentActor()});$("#dv-result",dialog).textContent="NPR "+r.npr+" · "+r.severity;return r};
 if(d.risk){$("#dv-g",dialog).value=d.risk.G;$("#dv-o",dialog).value=d.risk.O;$("#dv-d",dialog).value=d.risk.D}
 if(d.risk)$("#dv-result",dialog).textContent="NPR "+d.risk.npr+" · "+d.risk.severity;
 $("#dv-risk-author",dialog).value=currentActor();
 $("#dv-risk-save",dialog).onclick=()=>{
  try{
   const assessment=risk();
   const updated=assessRisk({G:assessment.G,O:assessment.O,D:assessment.D},db.grid,{assessedBy:$("#dv-risk-author",dialog).value});
   d.risk={G:updated.G,O:updated.O,D:updated.D,npr:updated.npr,severity:updated.severity};
   d.riskAssessment=updated;d.riskGridVersion=updated.gridVersion;d.riskGridSnapshot=updated.gridSnapshot;
   d.riskValidated=false;Object.assign(d,invalidateSectionApproval(d,"risk",{actor:currentActor(),reason:"Nouvelle cotation du risque"}));d.status="Risque évalué — validation AQ requise";
   save("RISK_ASSESSED",d.number);
   $("#dv-risk-approval",dialog).textContent="Évaluation enregistrée. Une validation AQ distincte est nécessaire.";
  }catch(error){alert(error.message)}
 };
 $("#dv-risk-approval",dialog).innerHTML=d.riskValidated?"Évaluation validée par AQ : "+esc(d.riskAssessment?.validation?.validatedBy||"Identité historique non renseignée"):(d.riskAssessment?"Évaluation enregistrée, en attente de validation AQ.":"Aucune évaluation enregistrée.");
 if(d.riskAssessment&&!d.riskValidated){
  const approve=document.createElement("button");approve.className="dv-btn dv-btn-secondary";approve.textContent="Valider l’évaluation AQ";approve.onclick=()=>{
   const validatedBy=currentActor();
   const comment=prompt("Commentaire / justification de validation AQ :");if(!comment?.trim())return;
   try{const approved=approveRiskAssessment(d,{validatedBy,comment});Object.assign(d,approved);d.finalClassification=approved.riskAssessment.severity;d.finalClassificationBy=validatedBy.trim();d.finalClassificationAt=approved.riskAssessment.validation.validatedAt;d.finalClassificationRationale=comment.trim();save("RISK_ASSESSMENT_APPROVED",d.number);$("#dv-risk-approval",dialog).textContent="Évaluation validée par "+validatedBy.trim()+" (prototype local).";}catch(error){alert(error.message)}
  };$("#dv-risk-approval",dialog).append(approve);
 }
 const containmentList=$("#dv-containment-list",dialog);
 const containmentSummary=$("#dv-containment-summary",dialog);
 const renderContainment=()=>{
  const measures=d.containment||[];
  const counts={"À réaliser":0,"En cours":0,"Réalisée — vérification requise":0,"Efficace":0,"Inefficace":0};
  measures.forEach(m=>{if(m.status==="Vérifiée — efficace"||m.verification?.decision==="Efficace")counts.Efficace++;else if(m.status==="Vérifiée — inefficace"||m.verification?.decision==="Inefficace")counts.Inefficace++;else if(Object.prototype.hasOwnProperty.call(counts,m.status))counts[m.status]++;});
  containmentSummary.innerHTML='<div class="dv-containment-stat"><b>'+measures.length+'</b><span>Total</span></div><div class="dv-containment-stat"><b>'+counts["À réaliser"]+'</b><span>À réaliser</span></div><div class="dv-containment-stat"><b>'+counts["En cours"]+'</b><span>En cours</span></div><div class="dv-containment-stat"><b>'+counts["Réalisée — vérification requise"]+'</b><span>À vérifier AQ</span></div><div class="dv-containment-stat"><b>'+counts.Efficace+'</b><span>Efficaces</span></div><div class="dv-containment-stat"><b>'+counts.Inefficace+'</b><span>Inefficaces</span></div>';
  if(!measures.length){containmentList.innerHTML='<div class="dv-containment-empty">Aucune action immédiate enregistrée pour le moment.</div>';return;}
  containmentList.innerHTML='<div class="dv-containment-table-wrap"><table class="dv-containment-table"><thead><tr><th scope="col">N°</th><th scope="col">Type d’action</th><th scope="col">Description</th><th scope="col">Responsable</th><th scope="col">Échéance</th><th scope="col">Statut</th><th scope="col">Suivi / vérification</th><th scope="col">Actions</th></tr></thead><tbody>'+measures.map((m,index)=>{
   const status=m.status||"À réaliser";
   const statusClass=status==="À réaliser"?"pending":status==="En cours"?"progress":status==="Réalisée — vérification requise"?"review":(m.verification?.decision==="Efficace"||status==="Vérifiée — efficace")?"success":(m.verification?.decision==="Inefficace"||status==="Vérifiée — inefficace")?"failure":"neutral";
   const actions=(status==="À réaliser"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-start="'+esc(m.id)+'">Démarrer</button>':"")+(status==="En cours"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-done="'+esc(m.id)+'">Déclarer réalisée</button>':"")+(status==="Réalisée — vérification requise"?'<button type="button" class="dv-btn dv-btn-secondary" data-cont-verify="'+esc(m.id)+'">Vérifier AQ</button>':"");
   const followup=(m.completionComment?'<div><b>Exécution :</b> '+esc(m.completionComment)+'</div>':"")+(m.verification?'<div><b>Vérification :</b> '+esc(m.verification.decision)+' — '+esc(m.verification.comment)+(m.verification.verifiedBy?' <small>('+esc(m.verification.verifiedBy)+')</small>':"")+'</div>':"");
   return '<tr><td class="dv-containment-number">'+(index+1)+'</td><td><b>'+esc(m.type||"—")+'</b></td><td>'+esc(m.description||"—")+'</td><td>'+esc(m.owner||"—")+'</td><td>'+esc(m.dueDate||"—")+'</td><td><span class="dv-containment-badge '+statusClass+'">'+esc(status)+'</span></td><td class="dv-containment-followup">'+(followup||'<span class="dv-muted">Aucun compte rendu</span>')+'</td><td><div class="dv-containment-actions">'+(actions||'<span class="dv-muted">Aucune action disponible</span>')+'</div></td></tr>';
  }).join("")+'</tbody></table></div>';
 };
 renderContainment();
 $("#dv-containment-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,addContainmentMeasure(d,{type:f.get("type"),description:f.get("description"),owner:companyUsers().find(u=>(u.full_name||u.username)===f.get("ownerSearch")||u.username===f.get("ownerSearch"))?.full_name||companyUsers().find(u=>u.username===f.get("ownerSearch"))?.username||"",dueDate:f.get("dueDate")},{actor:currentActor()}));
 const assigned=companyUsers().find(u=>(u.full_name||u.username)===f.get("ownerSearch")||u.username===f.get("ownerSearch"));
 if(!assigned)throw new Error("Le responsable sélectionné n’appartient pas à l’entreprise.");
 const created=d.containment[d.containment.length-1];
 window.QUALEXA_NOTIFICATIONS?.assignTask({solution:"DEVI",entityType:"Action immédiate",entityId:created.id,title:created.type,description:created.description,assigneeId:assigned.id,assigneeName:assigned.full_name||assigned.username,dueAt:created.dueDate,companyId:coreContext()?.company?.id});
 save("IMMEDIATE_ACTION_ASSIGNED",d.number);ev.currentTarget.reset();renderContainment();}catch(error){alert(error.message)}};
 containmentList.onclick=ev=>{const start=ev.target.closest("[data-cont-start]"),done=ev.target.closest("[data-cont-done]"),verify=ev.target.closest("[data-cont-verify]");try{if(start){Object.assign(d,updateContainmentMeasure(d,start.dataset.contStart,{status:"En cours",actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"containment",{actor:currentActor(),reason:"Mise à jour d’une action immédiate"}));save("CONTAINMENT_STARTED",d.number)}else if(done){const comment=prompt("Compte rendu d'exécution et résultat observé :");if(!comment?.trim())return;Object.assign(d,updateContainmentMeasure(d,done.dataset.contDone,{status:"Réalisée — vérification requise",actor:currentActor(),comment}));Object.assign(d,invalidateSectionApproval(d,"containment",{actor:currentActor(),reason:"Mise à jour d’une action immédiate"}));save("CONTAINMENT_COMPLETED",d.number)}else if(verify){const verifiedBy=currentActor();const decision=prompt("Résultat : saisir Efficace ou Inefficace");if(!decision)return;const comment=prompt("Commentaire de vérification :");if(!comment?.trim())return;Object.assign(d,verifyContainmentMeasure(d,verify.dataset.contVerify,{verifiedBy,decision,comment}));Object.assign(d,invalidateSectionApproval(d,"containment",{actor:currentActor(),reason:"Vérification d’une action immédiate"}));save("CONTAINMENT_VERIFIED",d.number)}renderContainment();}catch(error){alert(error.message)}};
 $("#dv-impact-author",dialog).value=currentActor();
 $("#dv-impact-save",dialog).onclick=()=>{try{const entries=Object.fromEntries(IMPACT_DOMAINS.map(domain=>[domain.id,{status:dialog.querySelector('[data-impact-status="'+domain.id+'"]').value,comment:dialog.querySelector('[data-impact-comment="'+domain.id+'"]').value}]));d.impactAssessment=assessImpact(entries,{assessedBy:currentActor(),rationale:$("#dv-impact-rationale",dialog).value});d.impactValidated=false;Object.assign(d,invalidateSectionApproval(d,"impact",{actor:currentActor(),reason:"Modification de l’évaluation d’impact"}));d.status="Impact évalué — approbation AQ requise";save("IMPACT_ASSESSED",d.number);$("#dv-impact-approval",dialog).textContent="Évaluation d’impact enregistrée. Approbation AQ distincte requise.";}catch(error){alert(error.message)}};
 if(d.impactAssessment?.approval){$("#dv-impact-approval",dialog).textContent="Évaluation approuvée par "+d.impactAssessment.approval.approvedBy+" (prototype local).";}else if(d.impactAssessment){$("#dv-impact-approval",dialog).textContent="Évaluation enregistrée, en attente d’approbation AQ.";}else{$("#dv-impact-approval",dialog).textContent="Aucune évaluation d’impact enregistrée."}
 if(d.impactAssessment&&!d.impactAssessment.approval){
  const impactApprove=document.createElement("button");
  impactApprove.className="dv-btn dv-btn-secondary";
  impactApprove.textContent="Approuver l’évaluation d’impact";
  impactApprove.onclick=()=>{
   const approvedBy=currentActor();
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

 const invNumber=(inv,index)=>inv.number||("INV-"+String(d.number||"DEV").replace(/[^A-Za-z0-9-]/g,"-")+"-"+String(index+1).padStart(2,"0"));
 const renderCauseTree=(items,group,parentId=null,level=0)=>items.filter(e=>e.group===group&&(e.parentId||null)===parentId).map(e=>'<li class="dv-ishikawa-node" style="--node-level:'+Math.min(level,4)+'"><div class="dv-ishikawa-node-main"><span>'+esc(e.content)+'</span><small>'+esc(e.createdBy)+' · '+esc(dateLabel(e.createdAt))+'</small><div class="dv-ishikawa-node-actions"><button type="button" class="dv-btn dv-btn-small" data-inv-edit="'+esc(e.id)+'">Modifier</button><button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-inv-delete="'+esc(e.id)+'">Supprimer</button></div></div>'+(renderCauseTree(items,group,e.id,level+1)?'<ul>'+renderCauseTree(items,group,e.id,level+1)+'</ul>':'')+'</li>').join("");
 const investigationReport=(inv,index)=>{
  const method=INVESTIGATION_METHODS.find(m=>m.id===inv.methodId),number=invNumber(inv,index),entries=inv.entries||[];
  const content=method?.kind==="category"
   ?'<div class="dv-report-fishbone"><div class="dv-report-fishbone-effect"><b>EFFET / PROBLÈME</b><span>'+esc(inv.problem||d.description||"—")+'</span></div><div class="dv-report-fishbone-grid">'+method.groups.map((group,index)=>'<section class="'+(index<3?'upper':'lower')+'"><h3>'+(index+1)+'. '+esc(group)+'</h3><ul>'+entries.filter(e=>e.group===group&&!e.parentId).map(e=>'<li>'+esc(e.content)+(entries.some(child=>child.parentId===e.id)?'<ul>'+entries.filter(child=>child.parentId===e.id).map(child=>'<li>'+esc(child.content)+'</li>').join("")+'</ul>':"")+'</li>').join("")+'</ul></section>').join("")+'</div></div>'
   :'<ol>'+entries.map(e=>'<li><b>'+esc(e.dimension||e.group||e.date||"Élément")+'</b> — '+esc(e.content)+'</li>').join("")+'</ol>';
  const html='<div class="dv-report"><div class="dv-report-header"><span>QUALEXA · DEVI</span><h1>Rapport d’investigation</h1><h2>'+esc(number)+'</h2></div><table class="dv-report-meta"><tr><th>Déviation</th><td>'+esc(d.number)+'</td><th>Méthode</th><td>'+esc(method?.label||inv.methodId)+'</td></tr><tr><th>Produit / lot</th><td>'+esc(d.designation||d.product||"—")+' / '+esc(d.lots||"—")+'</td><th>Statut</th><td>'+esc(inv.status||"En cours")+'</td></tr><tr><th>Créé par</th><td>'+esc(inv.createdBy||"—")+'</td><th>Création</th><td>'+esc(dateLabel(inv.createdAt))+'</td></tr><tr><th>Dernière modification</th><td colspan="3">'+esc(dateLabel(inv.updatedAt))+' · '+esc(inv.updatedBy||inv.createdBy||"—")+'</td></tr></table><h2>Problème / effet étudié</h2><p>'+esc(inv.problem||d.description)+'</p><h2>Éléments de l’analyse</h2>'+content+'<h2>Conclusion de l’investigation</h2><p>'+esc(inv.conclusion||"Conclusion non renseignée.")+'</p><footer>Document généré le '+esc(new Date().toLocaleString("fr-FR"))+'. Les éléments présentés comme hypothèses ne constituent pas, à eux seuls, une confirmation de cause racine.</footer></div>';
  openPrintDialog(dialog,{title:"Rapport d’investigation — "+number,subtitle:"Déviation "+d.number+" · "+(method?.label||inv.methodId),tableHtml:html});
  save("INVESTIGATION_REPORT_PDF_REQUESTED",d.number+" / "+number);
 };
 const renderInvestigations=()=>{invHost.innerHTML=(d.investigations||[]).map((inv,index)=>{
  const method=INVESTIGATION_METHODS.find(m=>m.id===inv.methodId),entries=inv.entries||[],number=invNumber(inv,index),isFishbone=method?.kind==="category";
  const visual=(isFishbone||method?.kind==="why")?workspaceSvg({...inv,problem:inv.problem||d.description||"Problème à analyser"}):'<div class="dv-method-grid">'+entries.map(e=>'<article><b>'+esc(e.group||e.dimension||e.date||"Élément")+'</b><p>'+esc(e.content)+'</p><small>'+esc(e.createdBy)+'</small><button type="button" class="dv-btn dv-btn-small" data-inv-edit="'+esc(e.id)+'">Modifier</button> <button type="button" class="dv-btn dv-btn-small dv-btn-danger" data-inv-delete="'+esc(e.id)+'">Supprimer</button></article>').join("")+'</div>';
  return '<section class="dv-callout dv-investigation-card" data-investigation-id="'+esc(inv.id)+'"><div class="dv-investigation-heading"><div><b>'+esc(method?.label||inv.methodId)+' — '+esc(number)+'</b><p>'+esc(inv.problem||d.description)+'</p><small>Créée par '+esc(inv.createdBy)+' · '+esc(dateLabel(inv.createdAt))+' · Modifiée '+esc(dateLabel(inv.updatedAt))+'</small></div><span class="dv-tag">'+esc(inv.status||"En cours")+' · '+entries.length+' élément(s)</span></div>'+(isFishbone?'<p class="dv-muted">Les éléments sont des hypothèses à examiner. Leur présence dans le diagramme ne confirme pas une cause racine.</p>':"")+visual+'<form class="dv-form" data-inv-entry="'+index+'"><div class="dv-form-grid">'+(isFishbone?'<label>Famille de causes<select name="group">'+method.groups.map(x=>'<option>'+esc(x)+'</option>').join("")+'</select></label><label>Cause parente (facultatif)<select name="parentId"><option value="">Cause principale</option>'+entries.filter(e=>!e.parentId).map(e=>'<option value="'+esc(e.id)+'">'+esc(e.group+" — "+e.content.slice(0,65))+'</option>').join("")+'</select></label>':method?.kind==="why"?'<label>Rattacher à<select name="parentId"><option value="">Problème initial</option>'+entries.filter(e=>(e.depth||1)<5).map(e=>'<option value="'+esc(e.id)+'">Pourquoi · '+esc(e.content.slice(0,65))+'</option>').join("")+'</select></label>':"")+(method?.kind==="qqoqccp"?'<label>Dimension<select name="dimension">'+["Qui","Quoi","Où","Quand","Comment","Combien","Pourquoi"].map(x=>'<option>'+x+'</option>').join("")+'</select></label>':"")+(method?.kind==="timeline"?'<label>Date / heure<input name="date" type="datetime-local" required></label>':"")+'<label class="dv-span-2">Nouvelle hypothèse / élément à examiner<textarea name="content" rows="2" required></textarea></label></div><button class="dv-btn dv-btn-secondary">Ajouter '+(isFishbone?'la cause / sous-cause':'à l’analyse')+'</button></form><form class="dv-form" data-inv-conclusion="'+index+'"><label>Conclusion de cette investigation<textarea name="conclusion" rows="3">'+esc(inv.conclusion||"")+'</textarea></label><div class="dv-form-actions"><button class="dv-btn dv-btn-secondary">Enregistrer la conclusion</button><button type="button" class="dv-btn dv-btn-primary" data-inv-finish="'+index+'">Terminer l’investigation</button><button type="button" class="dv-btn dv-btn-secondary" data-inv-report="'+index+'">Générer le rapport PDF</button></div></form></section>';
 }).join("")};

 renderInvestigations();
 const createInvestigationWorkspace=()=>{const form=$("#dv-investigation-create",dialog),feedback=$("#dv-investigation-create-feedback",dialog);try{if(!form||!feedback)throw new Error("Le formulaire de création de l’investigation est introuvable.");const methodId=form.elements.methodId.value,method=INVESTIGATION_METHODS.find(m=>m.id===methodId);if(!method)throw new Error("Sélectionne une méthode d’investigation valide.");d.investigations??=[];const created=createInvestigation(methodId,{title:method.label,problem:d.description,createdBy:currentActor()});created.number="INV-"+String(d.number||"DEV").replace(/[^A-Za-z0-9-]/g,"-")+"-"+String(d.investigations.length+1).padStart(2,"0");d.investigations.push(created);save("INVESTIGATION_CREATED",d.number+" / "+created.number);renderInvestigations();feedback.textContent="Espace créé : "+created.number+" — "+method.label+".";feedback.classList.add("success");const workspace=invHost.querySelector('[data-investigation-id="'+CSS.escape(created.id)+'"]');workspace?.classList.add("dv-investigation-front");workspace?.scrollIntoView({behavior:"smooth",block:"start"});workspace?.setAttribute("tabindex","-1");workspace?.focus({preventScroll:true});}catch(error){if(feedback){feedback.textContent="Création impossible : "+(error?.message||"erreur inconnue");feedback.classList.remove("success")}else alert(error?.message||"Erreur lors de la création.");}};
 $("#dv-investigation-create-btn",dialog).addEventListener("click",createInvestigationWorkspace);
 $("#dv-investigation-create",dialog).addEventListener("submit",ev=>{ev.preventDefault();ev.stopPropagation();createInvestigationWorkspace()});

 invHost.onsubmit=ev=>{const ef=ev.target.closest("[data-inv-entry]"),cf=ev.target.closest("[data-inv-conclusion]");if(!ef&&!cf)return;ev.preventDefault();const f=new FormData(ev.target);try{const index=Number((ef||cf).dataset[ef?"invEntry":"invConclusion"]),inv=d.investigations[index];if(ef){d.investigations[index]=addInvestigationEntry(inv,{content:f.get("content"),group:f.get("group"),dimension:f.get("dimension"),date:f.get("date"),parentId:f.get("parentId")},{actor:currentActor()});Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Modification de l’investigation"}));save("INVESTIGATION_ENTRY_ADDED",d.number+" / "+invNumber(inv,index));}else{d.investigations[index]=updateInvestigation(inv,{conclusion:f.get("conclusion"),actor:currentActor()});Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Modification de la conclusion d’investigation"}));save("INVESTIGATION_UPDATED",d.number+" / "+invNumber(inv,index));}renderInvestigations()}catch(error){alert(error.message)}};
 invHost.onclick=ev=>{
  const report=ev.target.closest("[data-inv-report]"),finish=ev.target.closest("[data-inv-finish]"),edit=ev.target.closest("[data-inv-edit]"),del=ev.target.closest("[data-inv-delete]");
  if(report){investigationReport(d.investigations[Number(report.dataset.invReport)],Number(report.dataset.invReport));return}
  if(finish){const index=Number(finish.dataset.invFinish),inv=d.investigations[index],conclusion=inv.conclusion||prompt("Saisir la conclusion de l’investigation avant de la terminer :");if(!conclusion?.trim()){alert("Une conclusion est obligatoire pour terminer l’investigation.");return}try{d.investigations[index]=updateInvestigation(inv,{conclusion,status:"Analyse terminée",actor:currentActor()});save("INVESTIGATION_COMPLETED",d.number+" / "+invNumber(inv,index));renderInvestigations()}catch(error){alert(error.message)}return}
  if(edit){const index=Number(edit.closest("[data-investigation-id]")?.querySelector("[data-inv-entry]")?.dataset.invEntry),inv=d.investigations[index],entry=inv?.entries?.find(x=>x.id===edit.dataset.invEdit);if(!entry)return;const value=prompt("Modifier l’élément d’investigation :",entry.content);if(value===null||!value.trim())return;entry.content=value.trim();entry.updatedAt=new Date().toISOString();entry.updatedBy=currentActor();inv.updatedAt=entry.updatedAt;inv.updatedBy=currentActor();save("INVESTIGATION_ENTRY_UPDATED",d.number+" / "+invNumber(inv,index));renderInvestigations();return}
  if(del){const index=Number(del.closest("[data-investigation-id]")?.querySelector("[data-inv-entry]")?.dataset.invEntry),inv=d.investigations[index],entry=inv?.entries?.find(x=>x.id===del.dataset.invDelete);if(!entry)return;if(inv.entries.some(x=>x.parentId===entry.id)){alert("Supprime d’abord les sous-causes rattachées à cet élément.");return}if(!confirm("Supprimer cet élément de l’investigation ? Cette opération sera tracée."))return;inv.entries=inv.entries.filter(x=>x.id!==entry.id);inv.updatedAt=new Date().toISOString();inv.updatedBy=currentActor();save("INVESTIGATION_ENTRY_DELETED",d.number+" / "+invNumber(inv,index));renderInvestigations()}
 };


 const causeHost=$("#dv-causes-list",dialog);
 const renderCauses=()=>{causeHost.innerHTML=(d.causes||[]).map(c=>'<section class="dv-callout"><b>'+esc(c.type)+' · '+esc(c.status)+'</b><p>'+esc(c.description)+'</p><small>Preuves liées : '+(c.evidenceIds?.length||0)+'</small><form class="dv-form" data-cause-evidence="'+esc(c.id)+'"><div class="dv-form-grid"><label>Référence preuve<input name="reference" required></label><label>Description preuve<input name="description" required></label></div><button class="dv-btn dv-btn-secondary">Lier une preuve</button></form><form class="dv-form" data-cause-status="'+esc(c.id)+'"><div class="dv-form-grid"><label>Statut<select name="status">'+CAUSE_STATUSES.map(x=>'<option'+(c.status===x?' selected':'')+'>'+x+'</option>').join("")+'</select></label><label>Justification<textarea name="justification" required>'+esc(c.justification||"")+'</textarea></label></div><button class="dv-btn dv-btn-secondary">Enregistrer le statut</button></form></section>').join("")};
 renderCauses();
 $("#dv-cause-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,addCause(d,{description:f.get("description"),type:f.get("type"),actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Ajout d’une cause"}));save("CAUSE_CREATED",d.number);ev.currentTarget.reset();renderCauses()}catch(error){alert(error.message)}};
 causeHost.onsubmit=ev=>{const ef=ev.target.closest("[data-cause-evidence]"),sf=ev.target.closest("[data-cause-status]");if(!ef&&!sf)return;ev.preventDefault();const f=new FormData(ev.target);try{if(ef){Object.assign(d,linkCauseEvidence(d,ef.dataset.causeEvidence,{reference:f.get("reference"),description:f.get("description")},{actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Ajout d’une preuve de cause"}));save("CAUSE_EVIDENCE_LINKED",d.number)}else{Object.assign(d,updateCauseStatus(d,sf.dataset.causeStatus,{status:f.get("status"),justification:f.get("justification"),actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Modification du statut d’une cause"}));save("CAUSE_STATUS_CHANGED",d.number)}renderCauses()}catch(error){alert(error.message)}};
 $("#dv-rca-save",dialog).onclick=()=>{try{Object.assign(d,validateRcaConclusion(d,{conclusion:$("#dv-rca-conclusion",dialog).value,actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"investigation",{actor:currentActor(),reason:"Modification de la conclusion RCA"}));save("RCA_CONCLUDED",d.number);alert("Conclusion RCA enregistrée.")}catch(error){alert(error.message)}};
 const effSelect=$("#dv-effectiveness-form select[name=actionId]",dialog),effHost=$("#dv-effectiveness-list",dialog);
 (d.actions||[]).filter(a=>a.status==="Terminée — vérification requise").forEach(a=>{const o=document.createElement("option");o.value=a.id;o.textContent=(a.number||"Action")+" — "+a.description;effSelect.append(o)});
 const renderEff=()=>{effHost.innerHTML=(d.actions||[]).filter(a=>a.effectiveness).map(a=>'<section class="dv-callout"><b>'+esc(a.number)+' · '+esc(a.effectiveness.status)+'</b><p>'+esc(a.effectiveness.criteria)+'</p>'+(a.effectiveness.conclusion?'<p>'+esc(a.effectiveness.conclusion.decision)+' — '+esc(a.effectiveness.conclusion.comment)+'</p>':'<button type="button" class="dv-btn dv-btn-secondary" data-eff-conclude="'+esc(a.id)+'">Conclure</button>')+(a.followUpRequired?'<p>Suivi requis : '+esc(a.followUpRequired.reason)+'</p>':'')+'</section>').join("")};
 renderEff();
 $("#dv-effectiveness-form",dialog).onsubmit=ev=>{ev.preventDefault();const f=new FormData(ev.currentTarget);try{Object.assign(d,createEffectivenessCheck(d,f.get("actionId"),{criteria:f.get("criteria"),method:f.get("method"),observationPeriod:f.get("observationPeriod"),operationsObserved:Number(f.get("operationsObserved")),expectedResult:f.get("expectedResult"),observedResult:f.get("observedResult"),owner:f.get("owner"),actor:currentActor()}));Object.assign(d,invalidateSectionApproval(d,"effectiveness",{actor:currentActor(),reason:"Ajout d’un contrôle d’efficacité"}));save("EFFECTIVENESS_CHECK_CREATED",d.number);renderEff()}catch(error){alert(error.message)}};
 effHost.onclick=ev=>{const btn=ev.target.closest("[data-eff-conclude]");if(!btn)return;try{const decision=prompt("Conclusion : Efficace ou Inefficace");if(!decision)return;Object.assign(d,concludeEffectivenessCheck(d,btn.dataset.effConclude,{decision,comment:prompt("Justification :")||"",verifiedBy:prompt("Vérificateur AQ :")||""}));Object.assign(d,invalidateSectionApproval(d,"effectiveness",{actor:currentActor(),reason:"Modification de la conclusion d’efficacité"}));save("EFFECTIVENESS_CONCLUDED",d.number);renderEff()}catch(error){alert(error.message)}};

// Le responsable unique pilote le dossier entier ; le déclarant initial reste conservé.
const responsibilityPanel=document.createElement("section");responsibilityPanel.className="dv-detail-section dv-responsibility-panel";
const sameCompanyUsers=companyUsers().filter(user=>String(user.company_id||user.companyId||"")===String(d.companyId||"")&&user.id);
const currentOwnerId=d.responsibleUserId||d.reporterId||"";
const ownerOptions=sameCompanyUsers.map(user=>'<option value="'+esc(user.id)+'"'+(String(user.id)===String(currentOwnerId)?' selected':'')+'>'+esc(user.full_name||user.username||user.id)+'</option>').join("");
responsibilityPanel.innerHTML='<hr><h3>Responsable de la déviation</h3><p class="dv-muted">Le responsable désigné pilote l’investigation, le plan d’action, l’avancement et la préparation de la clôture. Les autres collaborateurs habilités conservent leur accès selon leurs permissions.</p><div class="dv-responsibility-current"><b>Responsable actuel</b><span>'+esc(d.responsibleName||d.reporter||"À désigner")+'</span><small>Déclarant initial : '+esc(d.declarantName||d.reporter||"Non renseigné")+'</small></div><form class="dv-form" id="dv-responsible-form"><label>Nouveau responsable<select name="responsibleUserId" required><option value="">Sélectionner un utilisateur de la même entreprise</option>'+ownerOptions+'</select></label><button type="submit" class="dv-btn dv-btn-primary" '+(!sameCompanyUsers.length?'disabled':'')+'>Enregistrer le responsable</button><p class="dv-form-feedback" id="dv-responsible-feedback" role="status" aria-live="polite"></p></form>';
dialog.querySelector(".dv-detail").append(responsibilityPanel);
$("#dv-responsible-form",responsibilityPanel).onsubmit=ev=>{
 ev.preventDefault();const selectedId=String(new FormData(ev.currentTarget).get("responsibleUserId")||""),selected=sameCompanyUsers.find(user=>String(user.id)===selectedId),feedback=$("#dv-responsible-feedback",responsibilityPanel);
 if(!selected){feedback.textContent="Sélectionne un utilisateur de la même entreprise.";return}
 if(selectedId===String(d.responsibleUserId||"")){feedback.textContent="Cet utilisateur est déjà responsable.";return}
 const previous=d.responsibleName||d.reporter||"Non renseigné",previousId=d.responsibleUserId||"";
 d.responsibleUserId=selected.id;d.responsibleName=selected.full_name||selected.username||selected.id;
 d.responsibleHistory=Array.isArray(d.responsibleHistory)?d.responsibleHistory:[];
 d.responsibleHistory.push({from:previous,fromUserId:previousId,to:d.responsibleName,toUserId:selected.id,actor:currentActor(),at:new Date().toISOString()});
 save("DEVIATION_RESPONSIBLE_CHANGED",d.number+" · "+previous+" → "+d.responsibleName);
 feedback.textContent="Responsable du dossier mis à jour.";responsibilityPanel.querySelector(".dv-responsibility-current span").textContent=d.responsibleName;renderResponsibilityHistory();
};
const historyPanel=document.createElement("section");historyPanel.className="dv-detail-section dv-event-history";
historyPanel.innerHTML='<hr><h3>Historique des événements</h3><p class="dv-muted">Journal chronologique des opérations enregistrées dans ce dossier.</p><div id="dv-deviation-history-list"></div>';
dialog.querySelector(".dv-detail").append(historyPanel);
function renderResponsibilityHistory(){
 const list=$("#dv-deviation-history-list",historyPanel);
 // Fusionne l'historique du dossier avec les événements de l'audit DEVI qui référencent son numéro.
 const local=(d.history||[]).map(item=>({...item,source:"dossier"}));
 const global=(db.audit||[]).filter(item=>String(item.detail||"").includes(String(d.number||""))).map(item=>({type:item.action,detail:item.detail,actor:item.actor||"Utilisateur non historisé",at:item.at,source:"audit"}));
 const seen=new Set(),items=[...local,...global].filter(item=>{const key=[item.type,item.detail,item.at].join("|");if(seen.has(key))return false;seen.add(key);return true}).sort((a,b)=>String(b.at||"").localeCompare(String(a.at||"")));
 list.innerHTML=items.length?'<ol class="dv-history-list">'+items.map(item=>'<li><b>'+esc(item.type||"Événement")+'</b><span>'+esc(item.detail||"")+'</span><small>'+esc(item.actor||"Utilisateur non renseigné")+' · '+esc(dateLabel(item.at))+'</small></li>').join("")+'</ol>':'<p class="dv-empty">Aucun événement enregistré.</p>';
}
renderResponsibilityHistory();
const notesPanel=document.createElement("section");notesPanel.className="dv-detail-section dv-deviation-notes";
notesPanel.innerHTML='<hr><h3>Notes du dossier</h3><p class="dv-muted">Ajoute une observation ou une information utile. Chaque note conserve automatiquement son auteur et sa date d’ajout.</p><form class="dv-form" id="dv-deviation-note-form"><label>Nouvelle note<textarea name="content" rows="3" maxlength="4000" required placeholder="Saisis une note relative à cette déviation…"></textarea></label><button type="submit" class="dv-btn dv-btn-primary">Ajouter la note</button><p class="dv-form-feedback" id="dv-note-feedback" role="status" aria-live="polite"></p></form><div id="dv-deviation-notes-list"></div>';
dialog.querySelector(".dv-detail").append(notesPanel);
function renderDeviationNotes(){
 const list=$("#dv-deviation-notes-list",notesPanel),notes=(d.notes||[]).slice().sort((a,b)=>String(b.createdAt||"").localeCompare(String(a.createdAt||"")));
 list.innerHTML=notes.length?'<div class="dv-notes-list">'+notes.map(note=>'<article class="dv-note"><p>'+esc(note.content)+'</p><footer><b>'+esc(note.authorName||note.author||"Utilisateur")+'</b><time datetime="'+esc(note.createdAt||"")+'">'+esc(dateLabel(note.createdAt))+'</time></footer></article>').join("")+'</div>':'<p class="dv-empty">Aucune note pour le moment.</p>';
}
renderDeviationNotes();
$("#dv-deviation-note-form",notesPanel).onsubmit=ev=>{
 ev.preventDefault();const form=ev.currentTarget,content=String(new FormData(form).get("content")||"").trim(),feedback=$("#dv-note-feedback",notesPanel);
 if(!content){feedback.textContent="Saisis le contenu de la note.";return}
 const user=coreContext()?.user||{},at=new Date().toISOString();
 d.notes.push({id:crypto.randomUUID(),content,authorId:user.id||"",authorName:user.full_name||user.username||currentActor(),createdAt:at});
 save("DEVIATION_NOTE_ADDED",d.number+" · note ajoutée");form.reset();feedback.textContent="Note ajoutée avec son auteur et sa date.";renderDeviationNotes();renderResponsibilityHistory();
};

}
function actionPlan(id,root){
 const d=db.deviations.find(x=>x.id===id&&canAccessDeviationRecord(x));if(!d)return;
 const dialog=document.createElement("dialog");dialog.className="dv-dialog dv-plan-dialog";
 const statuses=["À faire","En cours","En attente","Terminée — vérification requise","Vérifiée","Rejetée","Annulée"];
 const causes=()=>d.causes||[];
 const progress=a=>["Terminée — vérification requise","Vérifiée"].includes(a.status)?100:Math.max(0,Math.min(100,Number(a.progress??0)));
 const rows=()=> (d.actions||[]).map(a=>{
  const due=new Date(a.dueDate+"T23:59:59"),today=new Date();today.setHours(0,0,0,0);
  const days=Math.ceil((due-today)/86400000),late=days<0&&!["Vérifiée","Rejetée","Annulée"].includes(a.status);
  const cause=causes().filter(c=>(a.causeIds||[]).includes(c.id)).map(c=>c.description).join("; ")||"—";
  return '<tr><td><b>'+esc(a.number||"—")+'</b></td><td>'+esc(a.type)+'</td><td class="dv-plan-action-cell">'+esc(a.description)+'</td><td>'+esc(cause)+'</td><td>'+esc(a.priority||"Normale")+'</td><td>'+esc(a.owner)+'</td><td>'+esc(a.startDate||"—")+'</td><td>'+esc(a.dueDate)+'</td><td class="'+(late?"dv-plan-late":"")+'">'+(late?Math.abs(days)+" j de retard":days>=0?days+" j":"—")+'</td><td>'+esc(a.status)+'</td><td><div class="dv-plan-progress"><span style="width:'+progress(a)+'%"></span></div><small>'+progress(a)+' %</small></td><td>'+esc(a.deliverable||a.execution?.comment||"—")+'</td><td>'+esc(a.observation||"—")+'</td><td><select data-action-status="'+esc(a.id)+'">'+(a.status==="Vérifiée"?["Vérifiée"]:statuses.filter(x=>x!=="Vérifiée")).map(x=>'<option'+(a.status===x?' selected':'')+'>'+esc(x)+'</option>').join("")+'</select></td></tr>';
 }).join("");
 const render=()=>{
  const actions=d.actions||[],done=actions.filter(a=>["Terminée — vérification requise","Vérifiée"].includes(a.status)).length;
  const late=actions.filter(a=>new Date(a.dueDate+"T23:59:59")<new Date()&&!["Vérifiée","Rejetée","Annulée"].includes(a.status)).length;
  $("#dv-plan-summary",dialog).innerHTML='<article><b>'+actions.length+'</b><span>Actions enregistrées</span></article><article><b>'+done+'</b><span>Terminées / en vérification</span></article><article><b>'+late+'</b><span>En retard</span></article>';
  $("#dv-plan-table",dialog).innerHTML=actions.length?'<div class="dv-table-wrap dv-plan-table-wrap"><table class="dv-plan-table"><thead><tr><th>ID</th><th>Type</th><th>Action</th><th>Cause associée</th><th>Priorité</th><th>Responsable</th><th>Début</th><th>Échéance</th><th>Jours restants / retard</th><th>Statut</th><th>Avancement</th><th>Livrable / preuve</th><th>Observation</th><th>Mise à jour</th></tr></thead><tbody>'+rows()+'</tbody></table></div>':'<div class="dv-empty">Aucune action enregistrée pour cette déviation.</div>';
  dialog.querySelectorAll("[data-action-progress]").forEach(input=>input.onchange=()=>{const value=Number(input.value);if(!Number.isInteger(value)||value<0||value>100){alert("L’avancement doit être compris entre 0 et 100 %.");render();return}const a=d.actions.find(x=>x.id===input.dataset.actionProgress);if(!a)return;if(["Terminée — vérification requise","Vérifiée","Rejetée","Annulée"].includes(a.status)){alert("L’avancement d’une action terminée ou clôturée n’est plus modifiable.");render();return}a.progress=value;a.history??=[];a.history.push({at:new Date().toISOString(),actor:currentActor(),action:"PROGRESS_UPDATED",details:value+" %"});save("ACTION_PROGRESS_UPDATED",d.number+" / "+a.number+" / "+value+" %");render()});
 dialog.querySelectorAll("[data-action-status]").forEach(select=>select.onchange=()=>{
   const actionId=select.dataset.actionStatus,next=select.value;
   const comment=["Terminée — vérification requise","Annulée","Rejetée"].includes(next)?prompt(next==="Terminée — vérification requise"?"Compte rendu d’exécution / résultat observé :":"Motif / justification de la décision :"):"";
   if(["Terminée — vérification requise","Annulée","Rejetée"].includes(next)&&!comment?.trim()){render();return}
   try{
    if(next==="Rejetée"){const a=d.actions.find(x=>x.id===actionId),at=new Date().toISOString();a.status=next;a.rejection={at,by:currentActor(),reason:comment.trim()};a.history??=[];a.history.push({at,actor:currentActor(),action:"REJECTED",details:comment.trim()});d.history??=[];d.history.push({at,action:"ACTION_REJECTED",actor:currentActor(),details:a.number})}
    else Object.assign(d,updateAction(d,actionId,{status:next,actor:currentActor(),comment:comment||""}));
    Object.assign(d,invalidateSectionApproval(d,"actionPlan",{actor:currentActor(),reason:"Modification du statut d’une action"}));save("ACTION_STATUS_UPDATED",d.number+" / "+actionId+" / "+next);render();
   }catch(error){alert(error.message);render()}
  });
 };
 dialog.innerHTML='<div class="dv-dialog-inner"><button class="dv-close" type="button" aria-label="Fermer">×</button><div class="dv-title"><div><span class="dv-kicker">PLAN D’ACTIONS DE LA DÉVIATION</span><h2>'+esc(d.number)+'</h2><p class="dv-muted">Tableau de pilotage des actions, responsables, échéances, avancement et retards.</p></div><button class="dv-btn dv-btn-primary" id="dv-plan-pdf" type="button">Exporter le plan en PDF</button></div><div id="dv-plan-summary" class="dv-plan-summary"></div><section class="dv-card"><h3>Registre détaillé des actions</h3><div id="dv-plan-table"></div><p class="dv-muted">Une action terminée reste en attente de vérification. La vérification d’efficacité et l’approbation AQ sont des étapes distinctes.</p></section><section class="dv-card"><h3>Ajouter une action</h3><form id="dv-plan-form" class="dv-form"><div class="dv-form-grid"><label>Type d’action<select name="type">'+ACTION_TYPES.map(t=>'<option>'+esc(t)+'</option>').join("")+'</select></label><label>Priorité<select name="priority"><option>Normale</option><option>Haute</option><option>Critique</option><option>Basse</option></select></label><label>Responsable<input name="ownerSearch" list="dv-company-users" placeholder="Rechercher un utilisateur…" required><datalist id="dv-company-users">'+userOptions()+'</datalist></label><label>Date de début<input name="startDate" type="date" value="'+new Date().toISOString().slice(0,10)+'" required></label><label>Échéance<input name="dueDate" type="date" required></label><label>Livrable / preuve attendue<input name="deliverable" placeholder="Document, enregistrement, résultat attendu"></label><label class="dv-span-2">Action à réaliser *<textarea name="description" rows="3" required></textarea></label><label class="dv-span-2">Causes associées<select name="causeIds" multiple size="3">'+causes().map(c=>'<option value="'+esc(c.id)+'">'+esc(c.description)+'</option>').join("")+'</select><small class="dv-muted">Sélection multiple possible parmi les causes enregistrées.</small></label><label class="dv-span-2">Observation / consigne<textarea name="observation" rows="2"></textarea></label></div><button class="dv-btn dv-btn-primary" type="submit">Ajouter au plan d’action</button></form></section></div>';
 const planApprovalHost=document.createElement("section");planApprovalHost.className="dv-section-approval-host";dialog.querySelector(".dv-dialog-inner").insertBefore(planApprovalHost,dialog.querySelector("#dv-plan-summary"));bindApprovalPanel(planApprovalHost,d,"actionPlan");
 root.append(dialog);dialog.showModal();$(".dv-close",dialog).onclick=()=>dialog.close();dialog.onclose=()=>dialog.remove();
 $("#dv-plan-pdf",dialog).onclick=()=>{
  const actions=d.actions||[];if(!actions.length){alert("Aucune action à exporter.");return}
  const headers=["ID","Type","Action","Cause associée","Priorité","Responsable","Date début","Échéance","Statut","Avancement","Livrable / preuve","Observation","Compte rendu"];
  const data=actions.map(a=>[a.number,a.type,a.description,causes().filter(c=>(a.causeIds||[]).includes(c.id)).map(c=>c.description).join("; "),a.priority||"Normale",a.owner,a.startDate||"",a.dueDate,a.status,progress(a)+" %",a.deliverable||"",a.observation||"",a.execution?.comment||""]);
  const cell=v=>"<td>"+esc(v??"")+"</td>";
  const tableHtml='<div class="dv-table-wrap"><table class="dv-print-table"><thead><tr>'+headers.map(h=>"<th>"+esc(h)+"</th>").join("")+'</tr></thead><tbody>'+data.map(row=>"<tr>"+row.map(cell).join("")+"</tr>").join("")+'</tbody></table></div>';
  openPrintDialog(root,{title:"QUALEXA DEVI — Plan d’action",subtitle:"Déviation : "+d.number+" · Extraction : "+new Date().toLocaleString("fr-FR")+" · "+actions.length+" action(s)",tableHtml});save("ACTION_PLAN_EXPORTED_PDF",d.number+" / "+actions.length+" action(s)");
 };
 $("#dv-plan-form",dialog).onsubmit=ev=>{
  ev.preventDefault();ev.stopPropagation();const f=new FormData(ev.currentTarget),assigned=companyUsers().find(u=>(u.full_name||u.username)===f.get("ownerSearch")||u.username===f.get("ownerSearch"));
  if(!assigned){alert("Sélectionne un utilisateur actif de l’entreprise.");return}
  if(f.get("dueDate")<f.get("startDate")){alert("L’échéance doit être égale ou postérieure à la date de début.");return}
  try{
   const updated=createAction(d,{type:f.get("type"),description:f.get("description"),owner:assigned.full_name||assigned.username,dueDate:f.get("dueDate"),priority:f.get("priority"),causeIds:f.getAll("causeIds"),observation:f.get("observation"),actor:currentActor()});
   const created=updated.actions[updated.actions.length-1];created.startDate=f.get("startDate");created.ownerId=assigned.id;created.ownerEmail=assigned.professional_email||assigned.email||"";created.deliverable=String(f.get("deliverable")||"").trim();Object.assign(d,updated);Object.assign(d,invalidateSectionApproval(d,"actionPlan",{actor:currentActor(),reason:"Ajout ou modification du plan d’action"}));
   const assignedTask=window.QUALEXA_NOTIFICATIONS?.assignTask({solution:"DEVI",entityType:"Action",entityId:created.id,title:created.type+" — "+d.number,description:created.description,assigneeId:assigned.id,assigneeName:assigned.full_name||assigned.username,dueAt:created.dueDate,companyId:coreContext()?.company?.id});if(assignedTask)created.taskId=assignedTask.id;
   save("ACTION_ASSIGNED",d.number+" / "+created.number);ev.currentTarget.reset();render();
  }catch(error){alert(error.message)}
 };
 render();
}
function settings(host,root){
 const maxNpr=()=>["G","O","D"].reduce((p,k)=>p*Math.max(...db.grid.scales[k].map(x=>Number(x.value))),1);
 const scaleMarkup=k=>'<fieldset><legend>'+k+'</legend><div data-scale="'+k+'">'+db.grid.scales[k].map(x=>'<div class="dv-scale-row" data-scale-row><b>'+x.value+'</b><input data-level-value type="hidden" value="'+x.value+'"><input data-level-label value="'+esc(x.label)+'" required aria-label="Libellé '+k+' niveau '+x.value+'"><textarea data-level-criterion rows="3" required aria-label="Critère justificatif intégré '+k+' niveau '+x.value+'">'+esc(x.criterion||"")+'</textarea><button type="button" class="dv-btn dv-btn-small" data-remove-level="'+k+'">Retirer</button></div>').join("")+'</div><button type="button" class="dv-btn dv-btn-secondary" data-add-level="'+k+'">＋ Ajouter un niveau</button></fieldset>';
 host.innerHTML='<div class="dv-title"><div><span class="dv-kicker">PARAMÉTRAGE AQ</span><h2>Grille G × O × D</h2><p>Chaque niveau comporte un libellé et un critère justificatif intégré à la cotation. L’AQ configure ces éléments et les seuils NPR. Les évaluations conservent leur grille d’origine.</p></div></div>'+card("Échelles et seuils NPR",'<form id="dv-grid" class="dv-form"><div class="dv-grid-settings">'+["G","O","D"].map(scaleMarkup).join("")+'</div><h3>Seuils NPR</h3><div class="dv-thresholds">'+db.grid.thresholds.map((t,i)=>'<label>Classe '+(i+1)+'<span><input name="min'+i+'" type="number" min="1" value="'+t.min+'" required> à <input name="max'+i+'" type="number" min="1" value="'+t.max+'" required> <input name="severity'+i+'" value="'+esc(t.severity)+'" aria-label="Libellé classe '+(i+1)+'" required></span></label>').join("")+'</div><p class="dv-muted">NPR maximal selon les échelles actuelles : <b id="dv-max-npr">'+maxNpr()+'</b>. Les seuils doivent couvrir toute la plage sans chevauchement.</p><button class="dv-btn dv-btn-primary">Enregistrer la grille AQ</button></form>')+card("Règles d’investigation",'<ul><li>Déviation mineure : outil d’investigation facultatif.</li><li>Déviation majeure ou critique : au moins un outil structuré obligatoire.</li><li>AMDEC reste réservée à l’évaluation des risques.</li></ul>');
 const form=$("#dv-grid",host);
 const recalc=()=>{const max=["G","O","D"].reduce((p,k)=>p*Math.max(...[...form.querySelectorAll('[data-scale="'+k+'"] [data-level-value]')].map(x=>Number(x.value))),1);$("#dv-max-npr",host).textContent=max;form.elements.max2.value=max};
 form.onclick=ev=>{
  const add=ev.target.closest("[data-add-level]"),remove=ev.target.closest("[data-remove-level]");
  if(add){const key=add.dataset.addLevel,container=form.querySelector('[data-scale="'+key+'"]'),rows=[...container.querySelectorAll("[data-scale-row]")];if(rows.length>=10){alert("Dix niveaux maximum par échelle.");return}const value=Math.max(0,...rows.map(row=>Number(row.querySelector("[data-level-value]").value)))+1;const row=document.createElement("div");row.className="dv-scale-row";row.setAttribute("data-scale-row","");row.innerHTML='<b>'+value+'</b><input data-level-value type="hidden" value="'+value+'"><input data-level-label value="Nouveau niveau" required aria-label="Libellé '+key+' niveau '+value+'"><textarea data-level-criterion rows="3" required aria-label="Critère justificatif intégré '+key+' niveau '+value+'" placeholder="Décrire le critère de cotation"></textarea><button type="button" class="dv-btn dv-btn-small" data-remove-level="'+key+'">Retirer</button>';container.append(row);recalc()}
  if(remove){const container=form.querySelector('[data-scale="'+remove.dataset.removeLevel+'"]');if(container.querySelectorAll("[data-scale-row]").length<=2){alert("Deux niveaux minimum par échelle.");return}remove.closest("[data-scale-row]").remove();[...container.querySelectorAll("[data-scale-row]")].forEach((row,index)=>{const value=index+1;row.querySelector("b").textContent=value;row.querySelector("[data-level-value]").value=value;row.querySelector("[data-level-label]").setAttribute("aria-label","Libellé "+remove.dataset.removeLevel+" niveau "+value)});recalc()}
 };
 form.onsubmit=ev=>{
  ev.preventDefault();
  const g=structuredClone(db.grid);
  for(const key of ["G","O","D"])g.scales[key]=[...form.querySelectorAll('[data-scale="'+key+'"] [data-scale-row]')].map((row,index)=>({value:index+1,label:String(row.querySelector("[data-level-label]").value||"").trim(),criterion:String(row.querySelector("[data-level-criterion]").value||"").trim()}));
  g.thresholds=g.thresholds.map((t,index)=>({min:Number(form.elements["min"+index].value),max:Number(form.elements["max"+index].value),severity:String(form.elements["severity"+index].value||"").trim()})).sort((a,b)=>a.min-b.min);
  g.version=Number(g.version||0)+1;
  const errors=validateRiskConfiguration(g);if(errors.length){alert(errors.join("\n"));return}
  db.grid=g;save("RISK_GRID_UPDATED","Version "+g.version);render(root,"settings");
 };
}
export function mountDevi(root){
 const user=coreContext()?.user;
 if(window.QUALEXA_MODULE_ACCESS?.hasAccess(user,"devi")!==true){
  root.classList.remove("hidden");root.innerHTML='<div class="dv-app"><div class="dv-callout" role="alert"><h2>Accès refusé</h2><p>Ton compte ne dispose pas de l’habilitation d’accès à QUALEXA DEVI. Contacte l’administrateur global.</p><button type="button" class="dv-btn dv-btn-secondary" data-back>Retour à l’espace QUALEXA</button></div></div>';
  root.querySelector("[data-back]").onclick=()=>{root.classList.add("hidden");root.dispatchEvent(new CustomEvent("devi:back",{bubbles:true}))};
  return;
 }
 const link=document.createElement("link");link.rel="stylesheet";link.href=new URL("./devi.css?v=1.41",import.meta.url).href;document.head.append(link);
 root.classList.remove("hidden");root.innerHTML='<div class="dv-app"><header class="dv-header"><div><span class="dv-kicker">QUALEXA / QUALITY MANAGEMENT</span><h1>DEVI <small>Deviation Management</small></h1></div><div class="dv-header-right"><span class="dv-local">● ENVIRONNEMENT LOCAL</span><button class="dv-btn dv-btn-light" data-back>← Espace QUALEXA</button></div></header><nav class="dv-nav"><button class="active" data-page="dashboard">Vue générale</button><button data-page="declare">Déclarer un événement</button><button data-page="events">Événements</button><button data-page="incidents">Incidents AQ</button><button data-page="deviations">Déviations</button><button data-page="investigations">Investigations</button><button data-page="actions">Actions</button><button data-page="capa">Suivi des CAPA</button><button data-page="my-deviations">Mes déviations</button><button data-page="my-tasks">Mes actions</button><button data-page="settings">Configuration AQ</button></nav><main class="dv-main" id="dv-content"></main><footer class="dv-footer">Prototype fonctionnel local · Données conservées dans ce navigateur · Non validé pour usage GMP</footer></div>';
 root.querySelector("[data-back]").onclick=()=>{root.classList.add("hidden");root.dispatchEvent(new CustomEvent("devi:back",{bubbles:true}))};
 root.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>nav(root,b.dataset.page));updateNavIndicators(root);render(root,"dashboard");
}
