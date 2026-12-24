import {
  INSPECT_TYPES, createChecklistTemplate, createChecklistRealization,
  formatInspectReference
} from "./services/checklist-domain.js";

const STORAGE_KEY = "qualexa.q-inspect.prototype.v1";
const COLUMNS = [
  { id: "number", title: "N° de l'écart" },
  { id: "instruction", title: "Consigne" },
  { id: "finding", title: "Constat" },
  { id: "actions", title: "Actions" },
  { id: "owner", title: "Responsable d’action" },
  { id: "deadline", title: "Deadline" },
  { id: "resolved", title: "Écart levé (Oui/Non)" }
];

// Les consignes ci-dessous sont reprises du document « checklist inspection locaux production ».
const PRODUCTION_CHAPTERS = [
  { id:"general", title:"1 — État général", items:[
    ["01","Présence de l'étiquette d'identification local correctement renseignée (produit, numéro de lot, date, visa)"],
    ["02","Présence de l'étiquette de nettoyage local correctement renseignée (produit, numéro de lot, date, visa)"],
    ["03","Vérifier l'état général des murs, plafond et sol."],
    ["04","Vérifier si l'éclairage est satisfaisant."],
    ["05","Vérifier l'absence de tout objet, ou équipement non nécessaire à l'activité du local"],
    ["06","Autre"]
  ]},
  { id:"material", title:"2 — Matière", items:[
    ["01","Vérifier le respect du flux matière."],
    ["02","Présence des étiquettes d'identification des contenants des MP/AC."],
    ["03","Présence des étiquettes d'identification des contenants du vrac correctement renseignées et visées."],
    ["04","Présence des étiquettes d'identification sur les détergents."],
    ["05","Présence des étiquettes d'identification des palettes. (si applicable)"],
    ["06","Autre"]
  ]},
  { id:"equipment", title:"3 — Matériel, équipement de mesure et de process", items:[
    ["01","Pression différentielle conforme."],
    ["02","Conditions atmosphérique conforme (T° ; HR%)"],
    ["03","Présence de l'étiquette de qualification correctement renseignée."],
    ["04","Présence de l'étiquette d'identification de l'équipement correctement renseignée."],
    ["05","Vérifier l'état général ainsi que la présence de tout objet, ou équipement non nécessaire à l'activité du local."],
    ["06","Présence des étiquettes sur le matériel à nettoyer et nettoyé."],
    ["07","Autre"]
  ]},
  { id:"people", title:"4 — Main d’œuvre", items:[
    ["01","Vérifier que l'opérateur est vêtu (tenue propre, tenue par zone, port des EPI et des gants)."],
    ["02","Vérifier le respect des règles d'hygiène."],
    ["03","Vérifier le respect du flux personnel."],
    ["05","Autres"]
  ]},
  { id:"method", title:"5 — Méthode", items:[] },
  { id:"cleaning", title:"V — Méthode / Nettoyage", items:[
    ["01","Vérifier l'état général du nettoyage du local, ainsi que les bouches d'air et l'éclairage."],
    ["02","Vérifier l'état de nettoyage des casiers (surface horizontal)."],
    ["03","Autres."]
  ]},
  { id:"storage", title:"VI — Stockage", items:[
    ["01","Vérifier si les fûts/Bins sont dépoussiérés, filmés et posés sur une palette."],
    ["02","Vérifier le stockage de matériel à nettoyer et nettoyé ainsi que le matériel de nettoyage."],
    ["03","Vérifier le stockage des consommables Production."]
  ]},
  { id:"documentation", title:"VII — Méthode / documentation", items:[
    ["01","Présence du classeur des SOP's relative au local."],
    ["02","Vérifier la présence, l'état et le renseignement des log book."],
    ["03","Vérifier la présence, l'état et du dossier de lot."],
    ["04","Vérifier l'absence d'étiquettes volantes."],
    ["05","Autres"]
  ]}
];

const productionTemplate = createChecklistTemplate({
  id:"production-inspection", type:INSPECT_TYPES.INSPECTION, mode:"STANDARD",
  title:"Inspection inopinée — Locaux de production",
  description:"Modèle basé sur le document transmis.",
  version:1, columns:COLUMNS,
  chapters:PRODUCTION_CHAPTERS.map(chapter=>({
    id:chapter.id,title:chapter.title,
    items:chapter.items.map(([number,label],i)=>({id:chapter.id+"-"+number+"-"+i,label,helpText:""}))
  }))
});

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];
let records = loadRecords();

function loadRecords() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("[Q-INSPECT] Lecture du stockage local impossible.", error);
    return [];
  }
}

/** Persiste les dossiers de démonstration dans le navigateur courant. */
function saveRecords() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(records)); }
  catch (error) { notify("Stockage local indisponible : exportez vos informations avant de quitter."); }
}

/** Affiche une notification temporaire et accessible à l'utilisateur. */
function notify(message) {
  const toast=$("#toast"); toast.textContent=message; toast.classList.add("show");
  window.clearTimeout(notify.timer); notify.timer=window.setTimeout(()=>toast.classList.remove("show"),3200);
}

/** Change la vue active sans recharger l'application. */
function showView(name) {
  $$(".view").forEach(view=>view.classList.toggle("active",view.id===name+"View"));
  $$(".tab").forEach(tab=>tab.classList.toggle("active",tab.dataset.view===name));
  if(name==="registry") renderRegistry();
  if(name==="dashboard") renderDashboard();
  window.scrollTo({top:0,behavior:"smooth"});
}

/** Calcule le nombre de points de contrôle du modèle affiché. */
function countItems(template) {
  return template.chapters.reduce((total,chapter)=>total+chapter.items.length,0);
}

/** Construit les champs de saisie d'un chapitre en conservant les colonnes globales. */
function renderChecklist() {
  const isBlank=$("#templateSelect").value==="blank";
  const chapters=isBlank?[{id:"free",title:"Chapitre 1 — À définir",items:[{id:"free-item-1",label:"Définir le premier point de contrôle"}]}]:productionTemplate.chapters;
  const total=countItems({chapters});
  $("#itemCount").textContent=total+" points";
  $("#checklistTitle").textContent=isBlank?"Check-list vierge":"Inspection des locaux de production";
  $("#checklistHint").textContent=isBlank?"Structure de démonstration : les modèles personnalisés seront activés dans une prochaine version.":"Renseignez le constat pour chaque consigne. En cas d'écart, documentez les actions et le responsable.";
  $("#checklistEditor").innerHTML=chapters.map(chapter=>`
    <section class="chapter"><header class="chapter-title">${escapeHtml(chapter.title)}</header>
    ${chapter.items.length?chapter.items.map((item,index)=>renderCheckRow(item,index)).join(""):'<div class="check-row"><span class="record-meta">Aucun point de contrôle défini dans cette rubrique dans le document source.</span></div>'}
    </section>`).join("");
}

/** Génère une ligne de contrôle avec constat, action, responsable et délai. */
function renderCheckRow(item,index) {
  const number=item.id.split("-").slice(-2,-1)[0] || String(index+1).padStart(2,"0");
  return `<article class="check-row" data-item-id="${escapeHtml(item.id)}">
    <div class="check-instruction"><span class="check-number">${escapeHtml(number)}</span>${escapeHtml(item.label)}</div>
    <div class="field-stack"><label>CONSTAT</label><textarea data-field="finding" placeholder="RAS / constat détaillé"></textarea></div>
    <div class="field-stack"><label>ÉCART LEVÉ</label><select data-field="resolved"><option value="">Non renseigné</option><option value="Oui">Oui</option><option value="Non">Non</option><option value="NA">N/A</option></select></div>
    <div class="check-extra">
      <div class="field-stack"><label>ACTIONS</label><textarea data-field="actions" placeholder="Action immédiate / action proposée"></textarea></div>
      <div class="field-stack"><label>RESPONSABLE D’ACTION</label><input data-field="owner" placeholder="Responsable"></div>
      <div class="field-stack"><label>DEADLINE</label><input data-field="deadline" type="date"></div>
      <div class="field-stack"><label>N° DE L’ÉCART</label><input data-field="number" value="" placeholder="Si écart"></div>
    </div>
  </article>`;
}

/** Protège l'affichage HTML des données saisies ou issues du modèle. */
function escapeHtml(value) {
  return String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
}

/** Collecte les valeurs de toutes les lignes de la check-list. */
function collectAnswers() {
  const answers={};
  $$(".check-row[data-item-id]").forEach(row=>{
    const values={};
    row.querySelectorAll("[data-field]").forEach(field=>{
      const key=field.dataset.field;
      const columnId=({finding:"finding",actions:"actions",owner:"owner",deadline:"deadline",resolved:"resolved",number:"number"})[key];
      if(columnId) values[columnId]=field.value.trim();
    });
    answers[row.dataset.itemId]=values;
  });
  return answers;
}

/** Réserve un numéro local distinct par type et année pour le prototype uniquement. */
function nextLocalReference(type,dateValue) {
  const year=(dateValue||new Date().toISOString().slice(0,10)).slice(0,4);
  const prefix=type==="AUDIT"?"AUD":"INS";
  const sequence=records.filter(record=>record.reference.startsWith(prefix+"-"+year+"-")).length+1;
  return formatInspectReference(type,Number(year),sequence);
}

/** Enregistre une réalisation et son instantané de modèle dans le registre local. */
function createRecord(event) {
  event.preventDefault();
  const type=$("#recordType").value;
  const isBlank=$("#templateSelect").value==="blank";
  const template=isBlank?createChecklistTemplate({
    type,mode:"FREE",title:"Check-list vierge",columns:COLUMNS,
    chapters:[{id:"free",title:"Chapitre 1",items:[{id:"free-item-1",label:"Point de contrôle libre"}]}]
  }):createChecklistTemplate({...productionTemplate,type});
  const date=$("#inspectionDate").value;
  const reference=nextLocalReference(type,date);
  const answers=collectAnswers();
  const realization=createChecklistRealization({
    template,reference,type,performedAt:date,performedBy:$("#inspector").value.trim(),
    area:$("#inspectionLocale").value.trim(),siteId:$("#inspectionLocation").value.trim(),
    answers,createdAt:new Date().toISOString()
  });
  realization.localStatus=$('input[name="localStatus"]:checked')?.value||"En activité";
  realization.findings=answers;
  realization.itemLabels=Object.fromEntries(template.chapters.flatMap(ch=>ch.items.map(item=>[item.id,item.label])));
  realization.templateSnapshot=template;
  realization.createdAt=new Date().toISOString();
  records.unshift(realization); saveRecords(); showView("dashboard");
  $("#realizationForm").reset(); $("#inspectionDate").value=new Date().toISOString().slice(0,10); renderChecklist();
  notify("Réalisation "+reference+" enregistrée dans ce navigateur.");
}

/** Détermine le nombre d'écarts non levés d'un dossier. */
function openDeviationCount(record) {
  return Object.values(record.findings||record.answers||{}).filter(row=>
    row.resolved==="Non" || (row.finding && !/^(RAS|NA|N\/A)$/i.test(row.finding.trim()) && row.resolved!=="Oui" && row.resolved!=="NA")
  ).length;
}

/** Met à jour les indicateurs du tableau de bord. */
function renderStats() {
  $("#statTotal").textContent=records.length;
  $("#statInspections").textContent=records.filter(r=>r.type==="INSPECTION").length;
  $("#statAudits").textContent=records.filter(r=>r.type==="AUDIT").length;
  $("#statOpen").textContent=records.reduce((sum,r)=>sum+openDeviationCount(r),0);
}

/** Affiche les dossiers récents et les accès à leur fiche détaillée. */
function renderDashboard() {
  renderStats();
  $("#recentRecords").innerHTML=records.length?records.slice(0,5).map(recordCard).join(""):'<div class="empty-state">Aucune réalisation enregistrée. Créez votre première inspection inopinée.</div>';
}

/** Construit une carte de dossier du registre. */
function recordCard(record) {
  const count=openDeviationCount(record);
  return `<article class="record-card"><div class="record-main"><span class="record-ref">${escapeHtml(record.reference)}</span><div class="record-title">${escapeHtml(record.area||"Local non précisé")} · ${record.type==="AUDIT"?"Audit qualité":"Inspection inopinée"}</div><div class="record-meta">${escapeHtml(record.performedAt||"Date non renseignée")} · ${escapeHtml(record.performedBy||"Inspecteur non renseigné")} · ${count} écart(s) à suivre</div></div><div class="record-side"><span class="status-pill ${count?"open":""}">${count?count+" écart(s)":"Aucun écart ouvert"}</span><button class="text-button" data-detail="${escapeHtml(record.id||record.reference)}">Consulter →</button></div></article>`;
}

/** Filtre et affiche le registre complet des réalisations. */
function renderRegistry() {
  const query=$("#searchRecords").value.trim().toLowerCase();
  const type=$("#filterType").value;
  const filtered=records.filter(record=>(!type||record.type===type)&&[record.reference,record.area,record.performedBy,record.siteId].some(value=>String(value||"").toLowerCase().includes(query)));
  $("#registryRecords").innerHTML=filtered.length?filtered.map(recordCard).join(""):'<div class="empty-state">Aucun dossier ne correspond à votre recherche.</div>';
}

/** Ouvre la fiche complète d'une réalisation avec ses constats et actions. */
function showDetail(key) {
  const record=records.find(item=>(item.id||item.reference)===key);
  if(!record)return;
  $("#detailTitle").textContent=record.reference;
  const cells=[["Type",record.type==="AUDIT"?"Audit qualité":"Inspection inopinée"],["Date",record.performedAt],["Locale",record.area],["Emplacement",record.siteId],["État du local",record.localStatus],["Inspecteur",record.performedBy],["Version modèle",record.templateVersion]];
  const answers=record.findings||record.answers||{};
  const chapters=record.templateSnapshot?.chapters||[];
  $("#detailBody").innerHTML='<div class="detail-grid">'+cells.map(([label,value])=>`<div class="detail-cell"><span>${escapeHtml(label)}</span><b>${escapeHtml(value||"—")}</b></div>`).join("")+'</div>'+
    chapters.map(chapter=>`<section class="detail-chapter"><h3>${escapeHtml(chapter.title)}</h3>${chapter.items.map(item=>{const row=answers[item.id]||{};return `<div class="detail-line"><strong>${escapeHtml(item.label)}</strong><span>Constat : ${escapeHtml(row.finding||"—")}</span><span>Action : ${escapeHtml(row.actions||"—")} · ${escapeHtml(row.owner||"—")} · ${escapeHtml(row.deadline||"—")} · Écart levé : ${escapeHtml(row.resolved||"—")}</span></div>`;}).join("")}</section>`).join("");
  $("#detailDialog").showModal();
}

$$(".tab").forEach(tab=>tab.addEventListener("click",()=>showView(tab.dataset.view)));
$$("[data-go]").forEach(button=>button.addEventListener("click",()=>showView(button.dataset.go)));
$("#templateSelect").addEventListener("change",renderChecklist);
$("#realizationForm").addEventListener("submit",createRecord);
$("#searchRecords").addEventListener("input",renderRegistry);
$("#filterType").addEventListener("change",renderRegistry);
$("#closeDetail").addEventListener("click",()=>$("#detailDialog").close());
document.addEventListener("click",event=>{
  const button=event.target.closest("[data-detail]");
  if(button)showDetail(button.dataset.detail);
});

$("#inspectionDate").value=new Date().toISOString().slice(0,10);
renderChecklist(); renderDashboard();
console.info("[Q-INSPECT] Prototype initialisé : données conservées dans le stockage local du navigateur.");
