
  const $ = id => document.getElementById(id);
  const bindElement = (id,...args) => { const element=$(id); if(!element){console.error(`[E-Logbook] Élément HTML #${id} absent : écouteur ${args[0]} non attaché.`); return false;} element.addEventListener(...args); return true; };
  const DEPARTMENTS = ["Production", "Maintenance", "Contrôle qualité", "Métrologie", "Utilité", "Gestion de stock"];
  const USER_DEPARTMENTS = [...DEPARTMENTS, "Assurance qualité"];
  const TYPES = ["Utilisation équipement", "Nettoyage équipement", "Nettoyage local", "Line Clearance", "Fabrication", "Conditionnement", "Intervention maintenance", "Maintenance préventive", "Maintenance corrective", "Étalonnage", "Vérification métrologique", "Utilités – relevé", "Utilisation instrument CQ", "Intervention qualité", "Autre"];
  const LOCAL_KEY = "elogbook_local_gmp_v3";
  let currentMode = "local";

  const MAX_FILE = 1024 * 1024;
  const $all = sel => [...document.querySelectorAll(sel)];
  const $$ = sel => [...document.querySelectorAll(sel)];
  const localId = () => crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = d => d ? new Date(d).toLocaleString("fr-FR") : "—";
  const datePart = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";
  const timePart = d => d ? new Date(d).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "—";
  const toast = msg => { const el=$("toast"), modal=document.querySelector("dialog:modal"); if(modal && !modal.contains(el)) modal.appendChild(el); else if(!modal && el.parentElement!==document.body) document.body.appendChild(el); el.textContent=msg; el.classList.add("show"); clearTimeout(el._hideTimer); el._hideTimer=setTimeout(()=>{el.classList.remove("show");if(el.parentElement!==document.body)document.body.appendChild(el);},3800); };
  let db = { users: [], equipment: [], entries: [], audit_events: [], operation_counters: {}, reference_counters: {}, settings: { cleaning_validity_days: 7, company_structure: {} }, companies: [{id:"company-default",name:"Entreprise par défaut"}], structures:[], registers:[], operation_events:[] }, currentUser = null, activeEntry = null, signatureAction = "realize";
  const adminSeed = { id:"local-admin", username:"admin", password:"adminadmin", full_name:"Administrateur", role:"global_admin", department:"Toutes les structures", company_id:null, active:true };

  function loadDB(){
    try { let raw=localStorage.getItem(LOCAL_KEY)||localStorage.getItem("elogbook_local_gmp_v2");if(!raw)raw=localStorage.getItem("elogbook_local_gmp_v1");const saved=JSON.parse(raw||"null"); if(saved&&typeof saved==="object") db={users:Array.isArray(saved.users)?saved.users:[],equipment:saved.equipment||[],entries:saved.entries||[],audit_events:saved.audit_events||[],operation_counters:saved.operation_counters||{},reference_counters:saved.reference_counters||{},settings:{cleaning_validity_days:7,company_structure:{},...(saved.settings||{})},companies:Array.isArray(saved.companies)&&saved.companies.length?saved.companies:[{id:"company-default",name:"Entreprise par défaut"}],structures:Array.isArray(saved.structures)?saved.structures:[],registers:Array.isArray(saved.registers)?saved.registers:[],operation_events:Array.isArray(saved.operation_events)?saved.operation_events:[]}; else db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},reference_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}],structures:[],registers:[],operation_events:[]}; }
    catch { db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}]}; }
    db.users=db.users.filter(u=>u.username!=="admin" && u.id!=="local-admin");
    db.users.unshift({...adminSeed});
    // Migrate older local records without changing their content.
    const normalizeDepartment = d => ({"Production LCQ":"Production","Laboratoire CQ":"Contrôle qualité","Contrôle Qualité":"Contrôle qualité","Utilités":"Utilité","Assurance Qualité":"Assurance qualité"}[d]||d||"Production");
    db.equipment.forEach(e=>{e.department=normalizeDepartment(e.department);if(!e.equipment_type)e.equipment_type="process";});
    db.users.forEach(u=>{if(u.role!=="global_admin")u.department=normalizeDepartment(u.department);});
    db.entries.forEach(e=>{
      if(!e.department) e.department=e.equipment?.department||"Production";
      e.department=normalizeDepartment(e.department);
      if(!e.realizer_name) e.realizer_name=e.created_by_name||"Non renseigné";
      if(e.status==="Vérifié" && !e.verified_by_qa_at) e.status="En attente de vérification AQ"; if(e.status==="En attente de vérification")e.status="En attente de vérification structure"; if(e.status==="Vérifié AQ")e.status="Opération vérifiée AQ";
      if(e.cancelled_at && e.status!=="Annulé") e.status="Annulé";
      if(!e.operation_start_at)e.operation_start_at=e.performed_at||e.created_at||new Date().toISOString();
      if(!e.declaration_at)e.declaration_at=e.operation_start_at;
    });
    db.entries.forEach(e=>{ if(e.late_entry===undefined)e.late_entry=false; if(!e.system_entered_at)e.system_entered_at=e.created_at||new Date().toISOString(); });
    db.companies=Array.isArray(db.companies)&&db.companies.length?db.companies:[{id:"company-default",name:"Entreprise par défaut"}];
    const defaultCompany=db.companies[0].id;
    db.users.forEach(u=>{if(u.role!=="global_admin"&&!u.company_id)u.company_id=defaultCompany;});
    db.equipment.forEach(e=>{if(!e.company_id)e.company_id=defaultCompany;});
    db.entries.forEach(e=>{if(!e.company_id)e.company_id=db.equipment.find(q=>q.id===e.equipment_id)?.company_id||defaultCompany;});
    db.settings=db.settings||{};db.settings.company_structure=db.settings.company_structure||{};
    if(db.settings.cleaning_validity_days!==undefined&&db.settings.cleaning_validity_days!==null&&!Object.keys(db.settings.company_structure).length){const legacyDays=Number(db.settings.cleaning_validity_days);const migratedDays=Number.isFinite(legacyDays)&&legacyDays>=0?legacyDays:7;for(const co of db.companies)for(const dep of DEPARTMENTS)db.settings.company_structure[`${co.id}::${dep}`]={cleaning_validity_days:migratedDays};}
    assignMissingOperationCodes();
    ensurePredefinedRegisters();
    assignReadableReferences();
    // Réassocie les équipements historiques à leur structure réelle lorsqu'un identifiant manque ou est incohérent.
    for(const equipment of db.equipment){
      const exact=(db.structures||[]).find(s=>s.id===equipment.structure_id&&s.company_id===equipment.company_id&&s.name===equipment.department&&s.active!==false);
      const byCompanyAndName=(db.structures||[]).find(s=>s.company_id===equipment.company_id&&s.name===equipment.department&&s.active!==false);
      if(!exact&&byCompanyAndName)equipment.structure_id=byCompanyAndName.id;
    }
    saveDB();
  }
  function operationMonthKey(dateValue){const d=new Date(dateValue);return `${String(d.getFullYear()).slice(-2)}-${String(d.getMonth()+1).padStart(2,"0")}`;}
  // Numérotation indépendante par entreprise et par mois.
  function operationCounterKey(companyId, monthKey){return `${companyId||"company-default"}::${monthKey}`;}
  function assignMissingOperationCodes(){
    db.operation_counters=db.operation_counters||{};
    for(const e of db.entries){
      const m=String(e.operation_code||"").match(/^(\d{2}-\d{2})-(\d{5})$/);
      if(m){const key=operationCounterKey(e.company_id,m[1]);db.operation_counters[key]=Math.max(Number(db.operation_counters[key]||0),Number(m[2]));}
    }
    const missing=db.entries.filter(e=>!e.operation_code).sort((a,b)=>new Date(a.system_entered_at||a.created_at||a.performed_at)-new Date(b.system_entered_at||b.created_at||b.performed_at));
    for(const e of missing){const stamp=e.system_entered_at||e.created_at||e.performed_at||new Date().toISOString();const month=operationMonthKey(stamp),key=operationCounterKey(e.company_id,month);db.operation_counters[key]=(Number(db.operation_counters[key])||0)+1;e.operation_code=`${month}-${String(db.operation_counters[key]).padStart(5,"0")}`;}
  }
  function nextReadableReference(prefix,dateValue=new Date()){
    db.reference_counters=db.reference_counters||{};
    const month=operationMonthKey(dateValue),key=prefix+"::"+month;
    db.reference_counters[key]=(Number(db.reference_counters[key])||0)+1;
    return prefix+"-"+month+"-"+String(db.reference_counters[key]).padStart(5,"0");
  }
  window.nextReadableReference=nextReadableReference;
  function assignReadableReferences(){
    db.reference_counters=db.reference_counters||{};
    db.companies=Array.isArray(db.companies)?db.companies:[];db.structures=Array.isArray(db.structures)?db.structures:[];db.equipment=Array.isArray(db.equipment)?db.equipment:[];db.users=Array.isArray(db.users)?db.users:[];db.registers=Array.isArray(db.registers)?db.registers:[];db.audit_events=Array.isArray(db.audit_events)?db.audit_events:[];db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
    const collections=[["CO",db.companies,"company_ref"],["STR",db.structures,"structure_ref"],["EQ",db.equipment,"equipment_ref"],["USR",db.users.filter(u=>u.id!=="local-admin"),"user_ref"],["REG",db.registers,"register_ref"],["AT",db.audit_events,"audit_ref"],["EVT",db.operation_events,"event_ref"]];
    for(const [prefix,items,field] of collections){
      for(const item of items){
        const match=String(item[field]||"").match(new RegExp("^"+prefix+"-(\\d{2}-\\d{2})-(\\d{5})$"));
        if(match){const key=prefix+"::"+match[1];db.reference_counters[key]=Math.max(Number(db.reference_counters[key])||0,Number(match[2]));}
      }
    }
    for(const [prefix,items,field] of collections){
      const missing=items.filter(item=>!item[field]).sort((a,b)=>new Date(a.created_at||a.timestamp||a.occurred_at||0)-new Date(b.created_at||b.timestamp||b.occurred_at||0));
      for(const item of missing)item[field]=nextReadableReference(prefix,item.created_at||item.timestamp||item.occurred_at||new Date());
    }
  }
  function readableIdFor(id){
    if(!id)return "—";
    if(id==="local-admin")return "ADM-LOCAL";
    const entry=db.entries.find(x=>x.id===id),equipment=db.equipment.find(x=>x.id===id),user=db.users.find(x=>x.id===id),register=db.registers.find(x=>x.id===id),company=db.companies.find(x=>x.id===id),structure=db.structures.find(x=>x.id===id),event=db.operation_events.find(x=>x.id===id);
    return entry?.operation_code||equipment?.equipment_ref||user?.user_ref||register?.register_ref||company?.company_ref||structure?.structure_ref||event?.event_ref||"Référence interne";
  }
  function auditReadableValue(value){
    if(Array.isArray(value))return value.map(auditReadableValue);
    if(value&&typeof value==="object"){
      const result={};
      for(const [key,item] of Object.entries(value)){
        if(key==="id"){result["Référence"]=readableIdFor(item);continue;}
        if(key.endsWith("_id")){result[key.replace(/_id$/,"_référence")]=readableIdFor(item);continue;}
        result[key]=auditReadableValue(item);
      }
      return result;
    }
    return value;
  }
  function auditRecordReference(a){
    const entry=db.entries.find(e=>e.id===a.record_id),equipment=db.equipment.find(e=>e.id===a.record_id),user=db.users.find(u=>u.id===a.record_id),register=db.registers.find(r=>r.id===a.record_id),company=db.companies.find(c=>c.id===a.record_id),structure=db.structures.find(s=>s.id===a.record_id),event=db.operation_events.find(e=>e.id===a.record_id);
    return a.operation_id||entry?.operation_code||equipment?.equipment_ref||user?.user_ref||register?.register_ref||company?.company_ref||structure?.structure_ref||event?.event_ref||"Référence interne";
  }

  function nextOperationCode(dateValue=new Date(),companyId="company-default") {db.operation_counters=db.operation_counters||{};const month=operationMonthKey(dateValue),key=operationCounterKey(companyId,month);db.operation_counters[key]=(Number(db.operation_counters[key])||0)+1;return `${month}-${String(db.operation_counters[key]).padStart(5,"0")}`;}
  function saveDB(){
    if(currentMode !== "local") return;
    try { localStorage.setItem(LOCAL_KEY,JSON.stringify(db)); }
    catch(error) { console.error("Local storage error",error); toast("Stockage local indisponible ou saturé. Exporte une archive avant de continuer."); }
  }
  function audit(action, table, id, summary, oldValue=null, newValue=null, reason=""){
    const entry=table==="entries"?db.entries.find(e=>e.id===id):null;
    const equipment=table==="equipment"?db.equipment.find(e=>e.id===id):null;
    const user=table==="users"?db.users.find(u=>u.id===id):null;
    const companyId=entry?.company_id||equipment?.company_id||user?.company_id||(table==="settings"?String(id).split("::")[0]:null)||(table==="companies"?id:null)||(!isAdmin()?currentUser?.company_id:null);
    const department=entry?.department||equipment?.department||user?.department||(table==="settings"?String(id).split("::")[1]||null:null)||(!isAdmin()?currentUser?.department:null);
    db.audit_events.unshift({id:localId(),audit_ref:nextReadableReference("AT"),occurred_at:new Date().toISOString(),timestamp:new Date().toISOString(),actor_id:currentUser?.id,actor_name:currentUser?.full_name||"Système",action,action_type:action,table_name:table,record_id:id,company_id:companyId,department,operation_id:entry?.operation_code||(table==="entries"?id:null),summary,old_value:oldValue,new_value:newValue,reason}); saveDB();
  }
  function showLanding(){ $("landingView").classList.remove("hidden");$("loginView").classList.add("hidden");$("appView").classList.add("hidden"); }
  function showLogin(msg=""){ $("landingView").classList.add("hidden");$("loginView").classList.remove("hidden");$("appView").classList.add("hidden");$("loginMessage").textContent=msg; }
  function showApp(){ $("landingView").classList.add("hidden");$("loginView").classList.add("hidden");$("appView").classList.remove("hidden"); }
  function page(name){ if(isCollaborator()&&(name==="equipment"||name==="audit")){toast("Cet onglet n’est pas accessible au niveau Collaborateur.");return;} if(name==="users"&&!canManageUsers()){toast(`Diagnostic accès — mode: ${currentMode||"inconnu"} ; rôle: ${currentUser?.role||"absent"} ; admin reconnu: ${isAdmin()} ; modérateur reconnu: ${isModerator()}.`);return;} if(name==="export"&&!(isAdmin()||currentUser?.role==="structure_verifier"||isQA())){toast("Accès réservé aux rôles habilités.");return;} const target=$(name+"Page");$all(".page").forEach(p=>p.classList.add("hidden"));target.classList.remove("hidden");target.classList.remove("page-enter");void target.offsetWidth;target.classList.add("page-enter");$all(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("pageTitle").textContent=({dashboard:"Vue générale",equipment:"Équipements",entries:"Registres & opérations",audit:"Audit trail",export:"Exports & rapports",users:"Paramètres"})[name]; }
  
  function initDraggableDialogs(){document.querySelectorAll("dialog").forEach(dialog=>{const header=dialog.querySelector(".dialog-head");if(!header||header.dataset.dragReady)return;header.dataset.dragReady="1";header.style.cursor="move";let dragging=false,dx=0,dy=0;header.addEventListener("pointerdown",event=>{if(event.target.closest("button,input,select,textarea,a"))return;const rect=dialog.getBoundingClientRect();dialog.style.position="fixed";dialog.style.margin="0";dialog.style.left=rect.left+"px";dialog.style.top=rect.top+"px";dialog.style.transform="none";dx=event.clientX-rect.left;dy=event.clientY-rect.top;dragging=true;header.setPointerCapture(event.pointerId);});header.addEventListener("pointermove",event=>{if(!dragging)return;const maxLeft=Math.max(0,window.innerWidth-dialog.offsetWidth),maxTop=Math.max(0,window.innerHeight-dialog.offsetHeight);dialog.style.left=Math.min(maxLeft,Math.max(0,event.clientX-dx))+"px";dialog.style.top=Math.min(maxTop,Math.max(0,event.clientY-dy))+"px";});const stop=()=>{dragging=false;};header.addEventListener("pointerup",stop);header.addEventListener("pointercancel",stop);});}
  function openConsultingModal(){ $("consultingModal").classList.remove("hidden");document.body.classList.add("consulting-modal-open");$("consultingMessage").textContent="";setTimeout(()=>$("consultingForm").querySelector('input[name="lastName"]').focus(),40); }
  function closeConsultingModal(){ $("consultingModal").classList.add("hidden");document.body.classList.remove("consulting-modal-open"); }
  async function submitConsultingRequest(e){
 e.preventDefault();const form=$("consultingForm"),button=form.querySelector('[type="submit"]'),message=$("consultingMessage"),data=Object.fromEntries(new FormData(form).entries());data.consent=form.elements.consent.checked;button.disabled=true;message.textContent="Enregistrement local…";message.className="";
 try{const queue=JSON.parse(localStorage.getItem("qualexa_consulting_requests")||"[]");queue.push({...data,created_at:new Date().toISOString()});localStorage.setItem("qualexa_consulting_requests",JSON.stringify(queue));form.reset();message.textContent="Demande enregistrée sur ce navigateur uniquement. Aucun envoi serveur en mode Local.";message.className="success";}
 catch(error){message.textContent="Impossible d’enregistrer la demande localement.";message.className="error";}
 finally{button.disabled=false;}
}


  const LANDING_COPY={
    fr:{
      navSolutions:"Solutions qualité",navConsulting:"Conseil qualité",navAcademy:"Formation",loginCta:"Accéder à E-Logbook ↗",
      kicker:"● PHARMACEUTICAL QUALITY",heroTitle:"La qualité pharmaceutique.<br><em>Plus simple. Plus maîtrisée.</em>",heroText:"Conseil, amélioration continue et solutions numériques conçues pour accompagner les systèmes qualité de l'industrie pharmaceutique.",explore:"Découvrir nos solutions →",expertise:"Découvrir notre expertise",consultTitle:"Des solutions dédiées<br><em>à la qualité pharmaceutique.</em>",consultLead:"Des solutions spécialisées pour structurer, suivre et améliorer les activités qualité au quotidien.",
      eDesc:"Digitalisez vos registres, la gestion des équipements et le suivi des opérations avec des circuits de vérification et une traçabilité centralisée.",
      deviDesc:"Déviations, investigations, analyses des causes et suivi des actions correctives.",capaDesc:"Planification, attribution, suivi des échéances et vérification de l'efficacité des actions.",riskiDesc:"Analyses de risques, matrices AMDEC et suivi des mesures de maîtrise.",academyDesc:"Formations pratiques pour développer les compétences en assurance qualité pharmaceutique.",
      consultingTag:"02 / CONSEIL & EXPERTISE QUALITÉ",consultingTitle:"Votre partenaire pour<br><em>la performance qualité.</em>",consultingText:"Un accompagnement expert et opérationnel pour renforcer votre système de management de la qualité, sécuriser la conformité BPF/GMP, préparer vos audits et inspections et améliorer durablement vos processus pharmaceutiques.",consultingCta:"Échanger sur votre projet qualité",consultingCaption:"Un premier échange pour comprendre vos enjeux et définir un accompagnement adapté.",
      service1:"Management & Assurance qualité",service1d:"Diagnostic SMQ, maîtrise des processus, conformité BPF/GMP et ICH Q10.",service2:"Audits qualité & inspections",service2d:"Audits internes et fournisseurs, préparation aux inspections et plans d'amélioration.",service3:"Amélioration continue & CAPA",service3d:"Analyse des causes, efficacité des actions et performance du système qualité.",service4:"Accompagnement qualité opérationnelle",service4d:"Déviations, change control, gestion documentaire, qualification et validation.",
      academyTag:"03 / FORMATION & DÉVELOPPEMENT DES COMPÉTENCES",academyTitle:"Développer les compétences,<br><em>renforcer la culture qualité.</em>",academyText:"Des contenus et parcours de formation ancrés dans les exigences et les réalités de l'industrie pharmaceutique.",academyPill:"PLATEFORME EN PRÉPARATION",
      modalTitle:"Parlons de votre projet qualité.",modalLead:"Présentez-nous votre besoin. Les champs marqués * sont obligatoires.",send:"Envoyer ma demande →",footer:"© 2026 QUALEXA. Tous droits réservés."
    },
    en:{
      navSolutions:"Quality solutions",navConsulting:"Quality consulting",navAcademy:"Training",loginCta:"Open E-Logbook ↗",
      kicker:"● PHARMACEUTICAL QUALITY",heroTitle:"Pharmaceutical quality.<br><em>Simpler. Better controlled.</em>",heroText:"Consulting, continuous improvement and digital solutions designed to support quality systems in the pharmaceutical industry.",explore:"Discover our solutions →",expertise:"Explore our expertise",consultTitle:"Solutions dedicated to<br><em>pharmaceutical quality.</em>",consultLead:"Specialized solutions to structure, control and improve day-to-day quality activities.",
      eDesc:"Digitize logbooks, equipment management and operational tracking with verification workflows and centralized traceability.",
      deviDesc:"Deviations, investigations, root-cause analysis and action tracking.",capaDesc:"Planning, assignment, due-date tracking and effectiveness checks for actions.",riskiDesc:"Risk assessments, FMEA matrices and monitoring of risk-control measures.",academyDesc:"Practical training to develop pharmaceutical quality assurance skills.",
      consultingTag:"02 / QUALITY CONSULTING & EXPERTISE",consultingTitle:"Your partner for<br><em>quality performance.</em>",consultingText:"Expert, practical support to strengthen your quality management system, ensure GMP compliance, prepare for audits and inspections, and sustainably improve pharmaceutical processes.",consultingCta:"Discuss your quality project",consultingCaption:"An initial discussion to understand your challenges and define the right support.",
      service1:"Quality management & assurance",service1d:"QMS diagnostics, process control, GMP compliance and ICH Q10.",service2:"Quality audits & inspections",service2d:"Internal and supplier audits, inspection readiness and improvement plans.",service3:"Continuous improvement & CAPA",service3d:"Root-cause analysis, action effectiveness and quality-system performance.",service4:"Operational quality support",service4d:"Deviations, change control, document management, qualification and validation.",
      academyTag:"03 / TRAINING & SKILLS DEVELOPMENT",academyTitle:"Develop capabilities,<br><em>strengthen quality culture.</em>",academyText:"Training content and learning paths grounded in the requirements and realities of the pharmaceutical industry.",academyPill:"PLATFORM IN DEVELOPMENT",
      modalTitle:"Let's discuss your quality project.",modalLead:"Tell us what you need. Fields marked * are required.",send:"Send my request →",footer:"© 2026 QUALEXA. All rights reserved."
    }
  };
  function setLandingLanguage(lang){
    const t=LANDING_COPY[lang]||LANDING_COPY.fr;
    const set=(selector,value,html=false)=>{const el=document.querySelector(selector);if(el){if(html)el.innerHTML=value;else el.textContent=value;}};
    document.documentElement.lang=lang;
    document.querySelectorAll("[data-language]").forEach(b=>b.classList.toggle("active",b.dataset.language===lang));
    set(".hero-kicker",t.kicker);set(".hero h1",t.heroTitle,true);set(".hero-copy>p",t.heroText);
    set(".hero-actions .cta-primary",t.explore);set(".hero-actions .cta-quiet",t.expertise);
    set(".section-intro h2",t.consultTitle,true);set(".section-intro>p",t.consultLead);
    set(".product-featured>p",t.eDesc);set(".product-card:nth-child(2)>p",t.deviDesc);set(".product-card:nth-child(3)>p",t.capaDesc);set(".product-card:nth-child(4)>p",t.riskiDesc);set(".product-card:nth-child(5)>p",t.academyDesc);
    set(".consulting-intro .section-tag",t.consultingTag);set(".consulting-intro h2",t.consultingTitle,true);set(".consulting-intro>p",t.consultingText);set(".consulting-cta",t.consultingCta);set(".consulting-caption",t.consultingCaption);
    document.querySelectorAll(".consulting-services>div").forEach((row,i)=>{set(".consulting-services>div:nth-child("+(i+1)+") strong",t["service"+(i+1)]);set(".consulting-services>div:nth-child("+(i+1)+") small",t["service"+(i+1)+"d"]);});
    set(".academy-band .section-tag",t.academyTag);set(".academy-band h2",t.academyTitle,true);set(".academy-band p",t.academyText);set(".academy-pill",t.academyPill);
    set("#consultingModalTitle",t.modalTitle);set(".consulting-modal-lead",t.modalLead);set(".consulting-submit-row .consulting-cta",t.send);
    set(".landing-footer>span",t.footer);
    document.querySelectorAll("[data-i18n]").forEach(el=>{if(t[el.dataset.i18n])el.textContent=t[el.dataset.i18n];});
    localStorage.setItem("qualexaLandingLanguage",lang);
  }
  function initLandingPreferences(){
    const theme=localStorage.getItem("qualexaLandingTheme")||"dark";
    $("landingView").dataset.theme=theme;
    $("landingThemeToggle").textContent=theme==="dark"?"☼":"☾";
    $("landingThemeToggle").addEventListener("click",()=>{const next=$("landingView").dataset.theme==="dark"?"light":"dark";$("landingView").dataset.theme=next;localStorage.setItem("qualexaLandingTheme",next);$("landingThemeToggle").textContent=next==="dark"?"☼":"☾";});
    document.querySelectorAll("[data-language]").forEach(b=>b.addEventListener("click",()=>setLandingLanguage(b.dataset.language)));
    setLandingLanguage(localStorage.getItem("qualexaLandingLanguage")||"fr");
  }



  const PREDEFINED_REGISTERS = [
    {key:"bulk_tracking",name:"Suivi des vracs",description:"Traçabilité des produits vracs et de leurs lots.",fields:[
      {label:"Désignation du produit vrac",key:"produit_vrac",type:"text",required:true},
      {label:"Numéro de lot",key:"numero_lot",type:"text",required:true},
      {label:"Quantité",key:"quantite",type:"number",required:true},
      {label:"Unité",key:"unite",type:"select",options:["kg","g","L","mL","unités"],required:true},
      {label:"Date et heure de fabrication / réception",key:"date_operation",type:"datetime-local",required:true},
      {label:"Statut du vrac",key:"statut_vrac",type:"select",options:["En cours","En attente de contrôle","Conforme","Bloqué","Transféré","Consommé"],required:true},
      {label:"Observation",key:"observation",type:"textarea",required:false}
    ]},
    {key:"reagent_tracking",name:"Suivi des réactifs",description:"Réception, ouverture, péremption et statut des réactifs.",fields:[
      {label:"Désignation du réactif",key:"designation_reactif",type:"text",required:true},
      {label:"Référence / numéro de lot",key:"reference_lot",type:"text",required:true},
      {label:"Fournisseur",key:"fournisseur",type:"text",required:false},
      {label:"Date et heure de réception",key:"date_reception",type:"datetime-local",required:true},
      {label:"Date et heure de péremption",key:"date_peremption",type:"datetime-local",required:true},
      {label:"Date et heure d'ouverture",key:"date_ouverture",type:"datetime-local",required:false},
      {label:"Conditions de stockage",key:"conditions_stockage",type:"text",required:false},
      {label:"Statut",key:"statut_reactif",type:"select",options:["Disponible","Ouvert","En quarantaine","Périmé","Épuisé","Éliminé"],required:true},
      {label:"Observation",key:"observation",type:"textarea",required:false}
    ]},
    {key:"spare_parts_tracking",name:"Suivi des pièces de rechange",description:"Suivi du stock, de la disponibilité et de l'affectation des pièces.",fields:[
      {label:"Désignation de la pièce",key:"designation_piece",type:"text",required:true},
      {label:"Référence de la pièce",key:"reference_piece",type:"text",required:true},
      {label:"Quantité en stock",key:"quantite_stock",type:"number",required:true},
      {label:"Seuil minimum",key:"seuil_minimum",type:"number",required:false},
      {label:"Emplacement",key:"emplacement",type:"text",required:false},
      {label:"Équipement concerné",key:"equipement_concerne",type:"text",required:false},
      {label:"Fournisseur",key:"fournisseur",type:"text",required:false},
      {label:"Date et heure de mouvement",key:"date_mouvement",type:"datetime-local",required:true},
      {label:"Nature du mouvement",key:"nature_mouvement",type:"select",options:["Entrée","Sortie","Inventaire","Ajustement"],required:true},
      {label:"Observation",key:"observation",type:"textarea",required:false}
    ]}
  ];
  function ensurePredefinedRegisters(){
    db.registers=Array.isArray(db.registers)?db.registers:[];
    db.structures=Array.isArray(db.structures)?db.structures:[];
    let changed=false;
    for(const company of db.companies){
      let structures=db.structures.filter(s=>s.company_id===company.id&&s.active!==false);
      if(!structures.length){
        structures=DEPARTMENTS.map((department,index)=>({id:company.id+"-"+(index+1),company_id:company.id,name:department,active:true}));
        db.structures.push(...structures);changed=true;
      }
      for(const structure of structures)for(const template of PREDEFINED_REGISTERS){
        let register=db.registers.find(r=>r.predefined_key===template.key&&r.company_id===company.id&&r.structure_id===structure.id);
        if(!register){
          register={id:"predefined-"+company.id+"-"+structure.id+"-"+template.key,register_ref:nextReadableReference("REG"),predefined_key:template.key,company_id:company.id,structure_id:structure.id,department:structure.name,name:template.name,description:template.description,record_mode:"B",requires_equipment:false,active:false,fields:template.fields.map(f=>({...f,options:[...(f.options||[])]})),created_at:new Date().toISOString()};
          db.registers.push(register);changed=true;
        }else{
          register.name=template.name;register.description=template.description;register.record_mode="B";register.requires_equipment=false;
          register.fields=template.fields.map(f=>({...f,options:[...(f.options||[])]}));
        }
      }
    }
    for(const register of db.registers)if(!register.predefined_key&&register.active!==false){
      register.active=false;register.legacy_disabled_at=new Date().toISOString();changed=true;
    }
    if(changed)saveDB();
  }
  // Fonction globale pour garantir sa disponibilité dans tous les modules/scripts de l’application.
  window.businessScopeRows = function(rows){
    return (Array.isArray(rows)?rows:[]).filter(entry=>canSeeEntry(entry));
  };
  function availableBusinessRegisters(){
    return (db.registers||[]).filter(r=>r.predefined_key&&r.active&&
      (isAdmin()||(r.company_id===currentUser?.company_id&&
      canSeeDepartment(r.department,r.company_id,r.structure_id))));
  }
  function renderPredefinedRegisterAdmin(){
    const host=$("predefinedRegisterAdmin");if(!host)return;
    if(!isAdmin()){host.innerHTML="";return;}
    const companies=db.companies||[],previousCompany=$("registerAdminCompany")?.value;
    const companyId=companies.some(c=>c.id===previousCompany)?previousCompany:(companies[0]?.id||"");
    const structures=(db.structures||[]).filter(s=>s.company_id===companyId&&s.active!==false),previousStructure=$("registerAdminStructure")?.value;
    const structureId=structures.some(s=>s.id===previousStructure)?previousStructure:(structures[0]?.id||"");
    host.innerHTML='<div class="form-grid register-admin-selectors"><label>Entreprise<select id="registerAdminCompany">'+companies.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===companyId?'selected':'')+'>'+esc(c.name)+'</option>').join("")+'</select></label><label>Structure<select id="registerAdminStructure">'+structures.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===structureId?'selected':'')+'>'+esc(s.name)+'</option>').join("")+'</select></label></div>';
    const selected=structures.find(s=>s.id===structureId);
    const choices=PREDEFINED_REGISTERS.map(t=>{const r=db.registers.find(x=>x.predefined_key===t.key&&x.company_id===companyId&&x.structure_id===structureId);return '<label class="register-choice"><input type="checkbox" data-register-toggle="'+esc(r?.id||"")+'" '+(r?.active?"checked":"")+' '+(!r?'disabled':'')+'><span><b>'+esc(t.name)+'</b><small>'+esc(t.description||"")+'</small></span></label>';}).join("");
    host.insertAdjacentHTML("beforeend",selected?'<div class="register-choice-grid">'+choices+'</div>':'<div class="empty">Aucune structure active pour cette entreprise.</div>');
    if($("registerAdminCompany"))$("registerAdminCompany").onchange=()=>renderPredefinedRegisterAdmin();
    if($("registerAdminStructure"))$("registerAdminStructure").onchange=()=>renderPredefinedRegisterAdmin();
    host.querySelectorAll("[data-register-toggle]").forEach(input=>input.addEventListener("change",()=>{if(!isAdmin())return;const r=db.registers.find(x=>x.id===input.dataset.registerToggle);if(!r)return;const old=r.active;r.active=input.checked;audit("CONFIGURE_REGISTER","register_definitions",r.id,(r.active?"Activation":"Désactivation")+" du registre "+r.name+" pour "+companyName(r.company_id)+" / "+r.department+".",{active:old},{active:r.active});saveDB();renderBusinessRegisters();toast("Configuration du registre enregistrée.");}));
  }

  function renderBusinessRegisters(){
    if(!$("businessRegisterTable"))return;
    ensurePredefinedRegisters();
    renderPredefinedRegisterAdmin();
    const registers=availableBusinessRegisters();
    const tabHost=$("businessRegisterTabs");
    if(tabHost){
      const tabs=[{id:"main",label:"Registre principal",icon:"▤"},...registers.map(r=>({id:r.id,label:r.name,icon:"▣"}))];
      if(!tabs.some(t=>t.id===window.activeBusinessRegisterTab))window.activeBusinessRegisterTab="main";
      tabHost.innerHTML=tabs.map(t=>'<button type="button" role="tab" aria-selected="'+(t.id===window.activeBusinessRegisterTab?'true':'false')+'" class="register-tab '+(t.id===window.activeBusinessRegisterTab?'active':'')+'" data-register-tab="'+esc(t.id)+'"><span>'+t.icon+'</span>'+esc(t.label)+'</button>').join("");
      tabHost.querySelectorAll("[data-register-tab]").forEach(btn=>btn.onclick=()=>{window.activeBusinessRegisterTab=btn.dataset.registerTab;renderBusinessRegisters();});
      const mainActive=window.activeBusinessRegisterTab==="main";
      $("entriesTable")?.closest(".panel")?.classList.toggle("hidden",!mainActive);
      $("businessOperationsPanel")?.classList.toggle("hidden",mainActive);
      $("addEntryBtn")?.classList.toggle("hidden",!mainActive||currentUser?.role==="viewer"||(isQA()&&!db.equipment.some(x=>x.equipment_type==="measurement")));
      $("newBusinessOperationBtn")?.classList.toggle("hidden",mainActive);
      const activeRegister=registers.find(r=>r.id===window.activeBusinessRegisterTab);
      if($("businessOperationsTitle"))$("businessOperationsTitle").textContent=activeRegister?activeRegister.name:"Registre supplémentaire";
      if($("businessOperationsDescription"))$("businessOperationsDescription").textContent=activeRegister?activeRegister.description||"Registre complémentaire":"Déclarations configurées pour votre entreprise et votre structure.";
    }
    $("businessRegisterTable").innerHTML=registers.length?'<table><thead><tr><th>Registre supplémentaire</th><th>Structure</th><th>Champs prédéfinis</th><th>Statut</th></tr></thead><tbody>'+registers.map(r=>'<tr><td><b>'+esc(r.name)+'</b><small>'+esc(r.description||"")+'</small></td><td>'+esc(r.department)+'</td><td>'+(r.fields||[]).length+'</td><td><span class="badge green">Actif</span></td></tr>').join("")+'</tbody></table>':'<div class="empty">Aucun registre supplémentaire n’est activé pour ton entreprise et ta structure. Le registre principal reste disponible.</div>';
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id));
    const visible=ops.filter(x=>(isAdmin()||canSeeEntry(x))&&(x.register_id===window.activeBusinessRegisterTab));
    const rows=[];
    for(const op of visible){
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      if(op.record_mode==="A"){for(const event of events)rows.push({op,event,mode:"A"});}
      else rows.push({op,event:events.find(e=>e.event_type==="end")||null,mode:"B"});
    }
    $("businessOperationsTable").innerHTML=rows.length?'<table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Début</th><th>Fin</th><th>Déclarant</th><th>Statut opération</th><th>Statut événement</th><th>Signatures</th><th>Données métier</th><th>Action</th></tr></thead><tbody>'+rows.map(({op,event,mode})=>{
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      const endEvent=events.find(e=>e.event_type==="end");
      const end=event?.event_type==="end"?event.event_at:(endEvent?.event_at||op.operation_end_at);
      const eventLabel=mode==="A"?(event?.event_type==="end"?"Fin":"Début"):"Opération complète";
      const action=op.deleted?"Supprimé logiquement":(event?.event_type==="end"?(event.workflow_stage!=="completed"?businessEventAction(event):"Vérifiée AQ"):(endEvent?"Fin déclarée – vérification en cours":'<button class="secondary" data-business-end="'+esc(op.id)+'">Déclarer la fin</button>'));
      return '<tr><td>'+esc(op.operation_code)+'</td><td>'+esc(op.type)+'</td><td>'+esc(op.department)+'</td><td>Mode '+mode+'</td><td>'+eventLabel+'</td><td>'+esc(fmt(op.operation_start_at))+'</td><td>'+esc(end?fmt(end):"En attente")+'</td><td>'+esc(op.realizer_name||op.created_by_name)+'</td><td>'+esc(op.status)+'</td><td>'+esc(event?.status||"—")+'</td><td>'+businessEventSignaturesHtml(mode,events,event)+'</td><td>'+businessValuesHtml(op)+'</td><td>'+action+(isAdmin()&&!op.deleted?'<button class="action-btn danger-btn" data-deleteentry="'+esc(op.id)+'">Supprimer</button>':'')+'</td></tr>';
    }).join("")+'</tbody></table>':'<div class="empty">Aucune déclaration de registre supplémentaire pour le moment.</div>';
    $("businessOperationsTable").querySelectorAll("[data-business-end]").forEach(b=>b.onclick=()=>declareBusinessEnd(b.dataset.businessEnd));
    $("businessOperationsTable").querySelectorAll("[data-event-sign]").forEach(b=>b.onclick=()=>signBusinessEvent(b.dataset.eventSign,b.dataset.stage));$("businessOperationsTable").querySelectorAll("[data-deleteentry]").forEach(b=>b.onclick=()=>logicallyDeleteEntry(b.dataset.deleteentry));
    const select=$("businessOperationRegister");
    if(select){select.innerHTML=registers.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' – '+esc(r.department)+'</option>').join("");if(window.activeBusinessRegisterTab!=="main"&&registers.some(r=>r.id===window.activeBusinessRegisterTab))select.value=window.activeBusinessRegisterTab;}
  }
  function businessEventSignaturesHtml(mode,events,event){
    const source=mode==="A"?(event?[event]:[]):events;
    const labels={realization:"Réalisation",structure_verification:"Superviseur",qa_verification:"AQ"};
    const rows=[];
    for(const ev of source)for(const stage of Object.keys(labels)){
      const sig=ev.event_data?.[`signature_${stage}`];
      if(sig)rows.push(`<div><b>${ev.event_type==="end"?"Fin":"Début"} · ${labels[stage]} :</b> ${esc(sig.signer_name||"—")} · ${esc(fmt(sig.signed_at))}</div>`);
    }
    return rows.join("")||'<span class="muted">Aucune signature</span>';
  }
  function businessValuesHtml(op){
    const fields=Array.isArray(op.register_fields_snapshot)?op.register_fields_snapshot:[];
    if(!fields.length)return '<span class="muted">—</span>';
    return fields.map(f=>{
      const value=op[f.key];
      const display=f.type==="checkbox"?(value?"Oui":"Non"):f.type==="datetime-local"?(value?fmt(value):"—"):(value===null||value===undefined||value===""?"—":String(value));
      return `<div><b>${esc(f.label)} :</b> ${esc(display)}</div>`;
    }).join("");
  }
  function eventsDate(value){return value?fmt(value):"—";}
  function businessEventAction(event){
    const operation=db.entries.find(x=>x.id===event.operation_id);if(!operation||!canSeeEntry(operation))return "En attente";
    const stage=event.workflow_stage;
    let allowed=false,next="";
    if(stage==="realization"&&event.declared_by_id===currentUser?.id){allowed=true;next="realization";}
    else if(stage==="structure_verification"&&currentUser?.role==="structure_verifier"&&currentUser.department===event.department){allowed=true;next="structure_verification";}
    else if(stage==="qa_verification"&&isQA()){allowed=true;next="qa_verification";}
    return allowed?`<button class="secondary" data-event-sign="${esc(event.id)}" data-stage="${next}">Signer : ${next==="realization"?"Réalisation":next==="structure_verification"?"Superviseur":"AQ"}</button>`:"En attente";
  }
  async function declareBusinessEnd(id){
 const op=db.entries.find(x=>x.id===id);if(!op||op.deleted||!canSeeEntry(op)||op.status==="Annulé")return;
 const entered=prompt("Date et heure réelles de fin (AAAA-MM-JJTHH:MM) :",toLocalInputValue(new Date()));if(entered===null)return;
 const date=new Date(entered);if(Number.isNaN(+date)||date>new Date()||date<new Date(op.operation_start_at)){toast("Date de fin invalide : elle doit être comprise entre le début et maintenant.");return;}
 if(db.operation_events.some(e=>e.operation_id===id&&e.event_type==="end")){toast("La fin de cette opération est déjà déclarée.");return;}
 const ev={id:localId(),operation_id:id,company_id:op.company_id,department:op.department,event_type:"end",event_at:date.toISOString(),declared_at:new Date().toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,workflow_stage:"realization",status:"Brouillon",event_data:{description:"Déclaration différée de fin"},created_at:new Date().toISOString()};
 db.operation_events.push(ev);op.operation_end_at=ev.event_at;audit("DECLARE_BUSINESS_END","operation_events",ev.id,`Fin déclarée pour ${op.operation_code}.`,null,ev);saveDB();refreshAll();toast("Fin déclarée localement. Elle suit son propre circuit de vérification.");
}
  async function signBusinessEvent(id,stage){
 const ev=db.operation_events.find(x=>x.id===id);if(!ev)return;const operation=db.entries.find(x=>x.id===ev.operation_id);if(!operation||operation.deleted||!canSeeEntry(operation)){toast("Opération hors de ton périmètre d’habilitation.");return;}const password=prompt("Confirme ton identité en saisissant ton mot de passe :");if(password===null)return;if(String(currentUser.password||"")!==password){toast("Mot de passe incorrect : signature refusée.");return;}const comment=prompt("Commentaire de signature (facultatif) :")||"",now=new Date().toISOString();
 if(stage==="realization"){if(ev.declared_by_id!==currentUser.id||ev.workflow_stage!=="realization"){toast("Seul le déclarant peut signer la réalisation.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_realization={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="structure_verification";ev.status="En attente de vérification structure";}
 else if(stage==="structure_verification"){if(currentUser.role!=="structure_verifier"||currentUser.company_id!==ev.company_id||currentUser.department!==ev.department||ev.workflow_stage!=="structure_verification"||ev.declared_by_id===currentUser.id){toast("Vérification réservée au superviseur habilité de la structure.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_structure_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="qa_verification";ev.status="En attente de vérification AQ";}
 else if(stage==="qa_verification"){if(!isQA()||currentUser.company_id!==ev.company_id||ev.workflow_stage!=="qa_verification"){toast("Vérification finale réservée à l’Assurance qualité de l’entreprise.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_qa_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="completed";ev.status="Vérifié AQ";}
 else return;
 audit("SIGN_BUSINESS_EVENT","operation_events",id,`Signature ${stage} – ${ev.operation_id}.`,null,{workflow_stage:ev.workflow_stage,status:ev.status});saveDB();refreshAll();toast("Signature de l’événement enregistrée localement.");
}
  async function createBusinessOperation(e){
 e.preventDefault();const register=db.registers.find(r=>r.id===$("businessOperationRegister").value);if(!register||!register.active||!register.predefined_key){toast("Sélectionne un registre supplémentaire prédéfini et actif.");return;}if(!isAdmin()&&!canSeeDepartment(register.department,register.company_id,register.structure_id)){toast("Ce registre supplémentaire n’est pas attribué à ton périmètre d’habilitation.");return;}
 const values={};for(const field of register.fields||[]){const input=$("businessOperationFields").querySelector(`[data-field-key="${CSS.escape(field.key)}"]`);if(input){values[field.key]=field.type==="checkbox"?input.checked:input.value;if(field.required&&(values[field.key]===""||values[field.key]===false)){toast(`Le champ « ${field.label} » est obligatoire.`);return;}if(field.type==="datetime-local"&&values[field.key]){const dateValue=new Date(values[field.key]);if(Number.isNaN(+dateValue)){toast(`La date et l’heure du champ « ${field.label} » sont invalides.`);return;}values[field.key]=dateValue.toISOString();}}}
 const start=new Date($("businessOperationStart").value);if(Number.isNaN(+start)||start>new Date()){toast("Date de début invalide.");return;}
 const equipmentId=$("businessOperationEquipment").value||null,equipment=equipmentId?db.equipment.find(x=>x.id===equipmentId):null;if(register.requires_equipment&&(!equipment||equipment.company_id!==register.company_id||equipment.structure_id!==register.structure_id)){toast("Équipement obligatoire et doit appartenir à la structure du registre.");return;}
 const now=new Date(),id=localId(),code=nextOperationCode(now,register.company_id),entry={id,operation_code:code,register_id:register.id,type:register.name,record_mode:register.record_mode,register_fields_snapshot:register.fields||[],operation_data:values,...values,equipment_id:equipmentId,equipment_code:equipment?.code||"",equipment_name:equipment?.name||"",equipment:equipment||null,company_id:register.company_id,structure_id:register.structure_id,department:register.department,description:$("businessOperationDescription").value.trim(),operation_start_at:start.toISOString(),performed_at:start.toISOString(),declaration_at:now.toISOString(),system_entered_at:now.toISOString(),created_at:now.toISOString(),realizer_name:currentUser.full_name,created_by_name:currentUser.full_name,created_by_id:currentUser.id,status:"Brouillon",workflow_stage:"realization"};
 db.entries.unshift(entry);const ev={id:localId(),operation_id:id,company_id:entry.company_id,department:entry.department,event_type:"start",event_at:start.toISOString(),declared_at:now.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,workflow_stage:"realization",status:"Brouillon",event_data:{...values,description:entry.description},created_at:now.toISOString()};db.operation_events.push(ev);audit("CREATE_BUSINESS_OPERATION","entries",id,`Déclaration de registre supplémentaire ${code} – ${register.name}.`,null,{...entry});saveDB();$("businessOperationDialog").close();e.target.reset();refreshAll();toast("Déclaration de registre supplémentaire créée localement.");
}
  function openBusinessOperationDialog(){
    const regs=availableBusinessRegisters();
    if(!regs.length){toast("Aucun registre supplémentaire n’est activé pour ta structure.");return;}
    $("businessOperationRegister").innerHTML=regs.map(r=>`<option value="${esc(r.id)}">${esc(r.name)} – ${esc(r.department)} (Mode ${r.record_mode})</option>`).join("");
    $("businessOperationStart").value=toLocalInputValue(new Date());renderBusinessOperationFields();$("businessOperationDialog").showModal();
  }
  function renderBusinessOperationFields(){
    const r=db.registers.find(x=>x.id===$("businessOperationRegister").value);if(!r)return;
    const equipmentField=$("businessOperationEquipmentField");
    equipmentField.classList.toggle("hidden",!r.requires_equipment);
    const equipmentOptions=visibleEquipment().filter(eq=>eq.company_id===r.company_id&&eq.structure_id===r.structure_id);
    $("businessOperationEquipment").innerHTML='<option value="">Sélectionner un équipement</option>'+equipmentOptions.map(eq=>`<option value="${esc(eq.id)}">${esc(eq.code)} – ${esc(eq.name)}</option>`).join("");
    $("businessOperationEquipment").required=!!r.requires_equipment;
    $("businessOperationFields").innerHTML=(r.fields||[]).map(f=>{
      const req=f.required?"required":"",id=`businessField_${f.key}`,base=`id="${id}" data-field-key="${esc(f.key)}" ${req}`;
      let input=f.type==="textarea"?`<textarea ${base} rows="2"></textarea>`:f.type==="select"?`<select ${base}><option value="">Sélectionner…</option>${(f.options||[]).map(o=>`<option>${esc(o)}</option>`).join("")}</select>`:f.type==="checkbox"?`<input ${base} type="checkbox">`:`<input ${base} type="${f.type==="datetime-local"?"datetime-local":f.type}" ${req}>`;
      return `<label>${esc(f.label)} ${f.required?"*":""}${input}</label>`;
    }).join("");
  }
  function exportBusinessCsv(){
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id));
    const rows=[];
    for(const op of ops){
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      if(op.record_mode==="A"){
        for(const ev of events)rows.push([op.operation_code,op.type,op.department,"Mode A",ev.event_type,ev.event_at,"",ev.declared_by_name,ev.status,JSON.stringify({...op.operation_data,...(ev.event_data||{})})]);
      }else{
        const end=events.find(e=>e.event_type==="end");
        rows.push([op.operation_code,op.type,op.department,"Mode B","Opération complète",op.operation_start_at,end?.event_at||"",op.realizer_name,`${op.status} / Fin : ${end?.status||"Non déclarée"}`,JSON.stringify({...op.operation_data,start_event_data:events.find(e=>e.event_type==="start")?.event_data||{},end_event_data:end?.event_data||{},end_event_declared_by:end?.declared_by_name||"",end_event_declared_at:end?.declared_at||"",end_event_status:end?.status||"Non déclarée"})]);
      }
    }
    const header=["Code","Registre","Structure","Mode","Événement","Début / date événement","Fin","Déclarant / réalisateur","Statut","Données"];
    const data=[header,...rows].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""').replace(/\\r?\\n/g," ")+'"').join(";")).join("\\r\\n");
    download(`registres_supplementaires_${new Date().toISOString().slice(0,10)}.csv`,"\\ufeff"+data,"text/csv;charset=utf-8");
    audit("EXPORT_BUSINESS_REGISTERS","register_definitions","all",`Export des registres métier : ${rows.length} ligne(s), modes A/B`);
  }
  function exportBusinessPdf(){
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id)),rows=[];
    for(const op of ops){const events=db.operation_events.filter(e=>e.operation_id===op.id);if(op.record_mode==="A")for(const ev of events)rows.push({code:op.operation_code,name:op.type,structure:op.department,mode:"A",event:ev.event_type,date:ev.event_at,status:ev.status,data:{...op.operation_data,...(ev.event_data||{})}});else{const end=events.find(e=>e.event_type==="end");rows.push({code:op.operation_code,name:op.type,structure:op.department,mode:"B",event:"Opération complète",date:op.operation_start_at,end:end?.event_at||"",status:`${op.status} / Fin : ${end?.status||"Non déclarée"}`,data:{...op.operation_data,start_event_data:events.find(e=>e.event_type==="start")?.event_data||{},end_event_data:end?.event_data||{},end_event_declared_by:end?.declared_by_name||"",end_event_declared_at:end?.declared_at||"",end_event_status:end?.status||"Non déclarée"}});}}
    const w=window.open("","_blank");if(!w){toast("Autorise les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registres supplémentaires</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#203040}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccd5dd;padding:5px;text-align:left;vertical-align:top}th{background:#eaf0f5}</style></head><body><h1>QUALEXA E-Logbook – Registres supplémentaires</h1><p>Exporté le ${esc(fmt(new Date()))} · ${rows.length} ligne(s)</p><table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Date début / événement</th><th>Fin</th><th>Statut</th><th>Données</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.structure)}</td><td>${r.mode}</td><td>${esc(r.event)}</td><td>${esc(fmt(r.date))}</td><td>${esc(r.end?fmt(r.end):"—")}</td><td>${esc(r.status)}</td><td>${esc(JSON.stringify(r.data))}</td></tr>`).join("")}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();audit("EXPORT_BUSINESS_REGISTERS_PDF","register_definitions","all",`PDF registres métier : ${rows.length} ligne(s)`);
  }

  function init(){
    // Le mode actif est choisi sur l’écran de connexion ; les sessions Cloud restent gérées par l’API.
    setInterval(()=>{if(currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}},60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}});
    bindElement("loginForm","submit",login);bindElement("consultingForm","submit",submitConsultingRequest);$all("[data-open-consulting]").forEach(b=>b.addEventListener("click",openConsultingModal));$all("[data-close-consulting]").forEach(b=>b.addEventListener("click",closeConsultingModal));bindElement("consultingModal","click",e=>{if(e.target===$("consultingModal"))closeConsultingModal();});$("logoutBtn").onclick=logout;$all("[data-open-login]").forEach(b=>b.addEventListener("click",()=>showLogin()));$all("[data-back-landing]").forEach(b=>b.addEventListener("click",showLanding));initLandingPreferences();
    $all(".nav-btn").forEach(b=>b.onclick=()=>page(b.dataset.page));$all("[data-goto]").forEach(b=>b.onclick=()=>page(b.dataset.goto));$all("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
    $("addEquipmentBtn").onclick=()=>openEquipmentDialog();$("addEntryBtn").onclick=openEntryDialog;$("addUserBtn").onclick=()=>openUserDialog();
    bindElement("equipmentForm","submit",saveEquipment);bindElement("equipmentCompanySelect","change",()=>populateEquipmentStructureOptions($("equipmentCompanySelect").value,""));bindElement("entryForm","submit",saveEntry);bindElement("signatureForm","submit",submitSignature);bindElement("cancelForm","submit",submitCancellation);bindElement("userForm","submit",saveUser);bindElement("reviewForm","submit",submitReview);bindElement("lateEntryCheckbox","change",toggleLateEntryFields);
    bindElement("equipmentSearch","input",renderEquipment);["equipmentCompanyFilter","equipmentDeptFilter","equipmentStatusFilter"].forEach(id=>$(id).addEventListener("change",renderEquipment));
    ["entryCompanyFilter","entryDeptFilter","entryStatusFilter","entryTypeFilter"].forEach(id=>$(id).addEventListener("change",renderEntries));
    bindElement("addEntrySearchCriterion","click",addSearchCriterion);
    bindElement("entryAdvancedSearch","input",renderEntries);
    bindElement("entryAdvancedSearch","change",renderEntries);
    bindElement("entryAdvancedSearch","click",e=>{const b=e.target.closest("[data-remove-criterion]");if(b){b.closest(".search-row").remove();refreshCriterionRemoveButtons();renderEntries();}});
    bindElement("entryEquipment","change",()=>{syncEntryDepartment();refreshPreviousProductPreview();});bindElement("entryType","change",()=>{syncCleaningType();refreshPreviousProductPreview();});bindElement("entryPerformedAt","change",refreshPreviousProductPreview);bindElement("entryPerformedAt","change",updateOperationEndFromDuration);bindElement("entryDurationValue","input",updateOperationEndFromDuration);bindElement("entryDurationUnit","change",updateOperationEndFromDuration);bindElement("changePreviousProduct","change",togglePreviousProductOverride);bindElement("userRoleSelect","change",refreshRoleOptions);bindElement("usersCompanyFilter","change",()=>renderUsers());bindElement("usersStructureFilter","change",()=>renderUsers());bindElement("userDepartment","change",refreshRoleOptions);bindElement("userCompany","change",()=>{const companyId=$("userCompany").value,items=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=items.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");refreshRoleOptions();});bindElement("settingsCompany","change",refreshSettingsEditor);bindElement("settingsDepartment","change",refreshSettingsEditor);bindElement("addCompanyBtn","click",addCompany);
    if($("refreshAudit"))$("refreshAudit").onclick=renderAudit;["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter"].forEach(id=>bindElement(id,"change",renderAudit));bindElement("auditSearch","input",renderAudit);bindElement("resetAuditFilters","click",()=>{["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter","auditSearch"].forEach(id=>{const el=$(id);if(el)el.value="";});renderAudit();});$("exportJsonBtn").onclick=exportJson;$("exportCsvBtn").onclick=exportCsv;
    bindElement("archiveFileInput","change",importLocalFile);
    bindElement("dangerAction","change",updateDangerControls);bindElement("dangerEquipmentSelect","change",updateDangerControls);bindElement("executeDangerAction","click",executeDangerAction);
    bindElement("entryEquipment","change",syncMeasuredValueField);bindElement("saveCleaningValidityBtn","click",saveCleaningValiditySetting);bindElement("saveMainRegisterModeBtn","click",saveMainRegisterMode);initDraggableDialogs();
    bindElement("businessOperationForm","submit",createBusinessOperation);
    bindElement("businessOperationRegister","change",renderBusinessOperationFields);
    bindElement("newBusinessOperationBtn","click",openBusinessOperationDialog);
    bindElement("exportBusinessCsvBtn","click",exportBusinessCsv);
    bindElement("exportBusinessPdfBtn","click",exportBusinessPdf);

    $("exportSelectedEquipmentCsv").onclick=exportSelectedEquipmentCsv;
    $("exportAllEquipmentCsvZip").onclick=exportAllEquipmentCsvZip;
    $("exportPdfBtn").onclick=exportPdfReport;bindElement("entrySortMode","change",renderEntries);
    const modeChoice=$("connectionMode");
    if(modeChoice) {
      currentMode="local";modeChoice.value="local";modeChoice.disabled=true;
      modeChoice.addEventListener("change",()=>{
        currentMode=modeChoice.value;
        $("loginModeHint").textContent=currentMode==="local"?"Mode Local : données conservées dans ce navigateur, indépendamment du Cloud.":"Mode Cloud : comptes et données centralisés sur Neon.";
      });
    }
    showLanding();

  }
  function setUserHeader(){ $("userName").textContent=currentUser.full_name;$("userRole").textContent=roleLabel(currentUser);$("userInitials").textContent=currentUser.full_name.slice(0,1).toUpperCase();$("connectionLabel").textContent=currentMode==="local"?"LOCAL · Navigateur":"CLOUD · Neon";$all(".admin-only").forEach(b=>b.classList.toggle("hidden",!isAdmin()));$all(".moderator-or-admin").forEach(b=>b.classList.toggle("hidden",!canManageUsers()));$all(".export-access").forEach(b=>b.classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isQA())));$all('.nav-btn[data-page="equipment"],.nav-btn[data-page="audit"]').forEach(b=>b.classList.toggle("hidden",isCollaborator()));$("addEquipmentBtn").classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isModerator()));$("addEntryBtn").classList.toggle("hidden",currentUser.role==="viewer"||(isQA()&&!db.equipment.some(x=>x.equipment_type==="measurement"))); }
  function refreshAll(){ synchronizeExpiredCleaningStatuses();renderDashboard();renderEquipment();renderEntries();renderAudit();renderUsers();fillOptions();fillExportEquipmentOptions();renderBusinessRegisters(); }
  function table(headers,rows){ if(!rows.length)return '<div class="empty">Aucun enregistrement à afficher.</div>';return `<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c??"—"}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
  // Rendu du registre par clés explicites : l'ordre des valeurs d'un tableau ne peut plus décaler les colonnes.
  function keyedTable(columns, records, className=""){
    if(!records.length)return '<div class="empty">Aucun enregistrement à afficher.</div>';
    return `<table class="${className}"><thead><tr>${columns.map(c=>`<th data-column="${esc(c.key)}">${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${records.map(record=>`<tr>${columns.map(c=>`<td data-column="${esc(c.key)}">${c.render?c.render(record):esc(record[c.key]??"—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function synchronizeExpiredCleaningStatuses(){
    const now=Date.now();let changed=false;
    for(const eq of db.equipment){
      if(!eq.clean_valid_until||["En maintenance","Hors service","Sale"].includes(eq.status))continue;
      const expiry=new Date(eq.clean_valid_until);if(Number.isNaN(+expiry))continue;
      // Les anciennes dates stockées à minuit sont interprétées comme valables jusqu'à la fin du jour indiqué.
      if(expiry.getHours()===0&&expiry.getMinutes()===0&&expiry.getSeconds()===0)expiry.setHours(23,59,59,999);
      if(now>+expiry){const previous=eq.status;eq.status="Sale";changed=true;audit("EXPIRATION_VALIDITE_NETTOYAGE","equipment",eq.id,`Équipement ${eq.code} automatiquement passé au statut Sale après expiration de la validité du nettoyage.`,{status:previous,clean_valid_until:eq.clean_valid_until},{status:"Sale",clean_valid_until:eq.clean_valid_until},"Expiration automatique de la validité du nettoyage");}
    }
    return changed;
  }
  const badge = s => `<span class="badge ${["Vérifié","Vérifié AQ","Opération vérifiée AQ","Réalisation signée – vérification non requise","Disponible","Propre"].includes(s)?"green":(["Hors service","En maintenance","Annulé"].includes(s)?"red":(["En attente de vérification","En attente de vérification structure","En attente de vérification AQ","Retourné pour correction","Sale"].includes(s)?"amber":""))}">${esc(s)}</span>`;
  function visibleEquipment(){return db.equipment.filter(canSeeEquipment);}
  function visibleEntries(){return db.entries.filter(canSeeEntry);}
  function renderDashboard(){
    const globalAQ=isQA();
    const eq=globalAQ?db.equipment.filter(e=>canSeeEquipment(e)):isAdmin()?[]:db.equipment.filter(e=>canSeeEquipment(e));
    const en=globalAQ?db.entries.filter(e=>canSeeEntry(e)):isAdmin()?[]:db.entries.filter(e=>canSeeEntry(e));
    const scopeText=globalAQ?`Périmètre AQ – ${companyName(currentUser.company_id)} – structures autorisées`:isAdmin()?"Compte administrateur – gestion globale des entreprises, comptes et paramètres ; aucune vue opérationnelle globale":`Vue limitée à ${companyName(currentUser.company_id)} – ${currentUser?.department||"—"}`;
    $("dashboardPage").querySelector(".welcome p:not(.eyebrow)").textContent=scopeText;
    $("statEquipment").textContent=eq.length;$("statEntries").textContent=en.length;
    $("statRealized").textContent=en.filter(e=>e.realization_signed_at&&!e.verified_at&&!e.verification_exempt&&e.status!=="Annulé").length;
    $("statStructurePending").textContent=en.filter(e=>e.status==="En attente de vérification structure").length;
    $("statQAPending").textContent=en.filter(e=>e.status==="En attente de vérification AQ").length;
    $("statVerified").textContent=en.filter(e=>e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ").length;
    $("statReturned").textContent=en.filter(e=>e.status==="Retourné pour correction").length;$("statExempt").textContent=en.filter(e=>e.verification_exempt).length;
    $("statBlocked").textContent=eq.filter(e=>["Hors service","En maintenance"].includes(e.status)).length;
    const structureQueue=en.filter(e=>e.status==="En attente de vérification structure"&&!e.verification_exempt),qaQueue=en.filter(e=>e.status==="En attente de vérification AQ"&&!e.verification_exempt);
    $("structureQueue").innerHTML=table(["Structure","Identification opération","Équipement","Date","Réalisateur","Action"],structureQueue.map(e=>[esc(e.department),esc(e.operation_code||"—"),esc(e.equipment_code),fmt(e.operation_start_at||e.performed_at),esc(e.realizer_name),`<button class="action-btn" data-queue-detail="${e.id}">Consulter</button>`]));
    $("qaQueue").innerHTML=table(["Structure d’origine","Identification opération","Équipement","Réalisateur","Vérification structure","Action"],qaQueue.map(e=>[esc(e.department),esc(e.operation_code||"—"),esc(e.equipment_code),esc(e.realizer_name),fmt(e.verified_at),`<button class="action-btn" data-queue-detail="${e.id}">Consulter</button>`]));
    $all("[data-queue-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.queueDetail));
    $("structureQueuePanel").classList.toggle("hidden",!(isQA()||currentUser?.role==="structure_verifier"));$("qaQueuePanel").classList.toggle("hidden",!isQA());
    const statusEquipment=eq.filter(x=>["Sale","En maintenance"].includes(x.status));$("equipmentStatusList").innerHTML=table(["Équipement","Structure","Statut","Fin validité nettoyage"],statusEquipment.map(x=>[esc(x.code+" – "+x.name),esc(x.department),badge(x.status),esc(x.clean_valid_until?fmt(x.clean_valid_until):"—")]));
    $("recentEntries").innerHTML=table(["Identification de l’opération","Date","Nom de l’équipement","Codification","Type","Produit","Lot","Réalisateur","Statut"],en.slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,8).map(e=>[esc(e.operation_code||"—"),datePart(e.operation_start_at||e.performed_at)+" "+timePart(e.operation_start_at||e.performed_at),esc(e.equipment_name||"—"),esc(e.equipment_code||"—"),esc(e.type),esc(e.product||"—"),esc(e.batch||"—"),esc(e.realizer_name||"—"),badge(e.status)]));
  }
  function populateEquipmentStructureOptions(companyId,selectedDepartment=""){
    const select=$("equipmentDepartmentSelect");if(!select)return;
    let structures=(db.structures||[]).filter(s=>s.company_id===companyId&&s.active!==false);
    if(!isAdmin()&&!isQA()&&currentUser?.structure_id)structures=structures.filter(s=>s.id===currentUser.structure_id);
    if(isQA())structures=structures.filter(s=>qaCanAccessStructure(s.id,s.name,companyId));
    select.innerHTML=structures.map(s=>`<option value="${esc(s.name)}" data-structure-id="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    const preferred=structures.find(s=>s.name===selectedDepartment)||(!isAdmin()?structures.find(s=>s.id===currentUser?.structure_id):null)||structures[0];
    if(preferred)select.value=preferred.name;
    else select.innerHTML='<option value="">Aucune structure active disponible</option>';
  }
  function fillOptions(){
    const eq=visibleEquipment().filter(e=>!isQA()||e.equipment_type==="measurement");
    $("entryType").innerHTML=TYPES.map(t=>`<option>${esc(t)}</option>`).join("");
    $("entryTypeFilter").innerHTML='<option value="">Tous les types</option>'+TYPES.map(t=>`<option>${esc(t)}</option>`).join("");
    $("entryEquipment").innerHTML=eq.map(e=>`<option value="${esc(e.id)}">${esc(e.code)} – ${esc(e.name)} (${esc(e.department)})</option>`).join("");
    const companyOptions=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);
    ["equipmentCompanyFilter","entryCompanyFilter"].forEach(id=>{const el=$(id);if(el)el.innerHTML='<option value="">Toutes les entreprises autorisées</option>'+companyOptions.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");});
    const visibleDepartments=[...new Set(visibleEquipment().map(e=>e.department).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
    ["equipmentDeptFilter","entryDeptFilter"].forEach(id=>{const el=$(id);if(el)el.innerHTML='<option value="">Toutes les structures autorisées</option>'+visibleDepartments.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join("");});
    const equipmentCompany=$("equipmentCompanySelect");
    if(equipmentCompany){
      const previous=equipmentCompany.value;
      equipmentCompany.innerHTML=companyOptions.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
      equipmentCompany.value=companyOptions.some(c=>c.id===previous)?previous:(currentUser?.company_id||companyOptions[0]?.id||"");
      equipmentCompany.disabled=!isAdmin();
      populateEquipmentStructureOptions(equipmentCompany.value,$("equipmentDepartmentSelect")?.value||currentUser?.department||"");
    }
    $("userDepartment").innerHTML=USER_DEPARTMENTS.map(d=>`<option>${esc(d)}</option>`).join("");
    $("userCompany").innerHTML=db.companies.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");
    refreshRoleOptions();syncEntryDepartment();
  }
  function canManageEquipment(e){return (isAdmin()&&!!e)||((currentUser?.role==="structure_verifier"||isModerator())&&canSeeEquipment(e));}
  function renderEquipment(){const q=$("equipmentSearch").value.toLowerCase(),co=$("equipmentCompanyFilter").value,dep=$("equipmentDeptFilter").value,st=$("equipmentStatusFilter").value;const data=visibleEquipment().filter(e=>[e.code,e.name,e.department,e.location,companyName(e.company_id)].join(" ").toLowerCase().includes(q)&&(!co||e.company_id===co)&&(!dep||e.department===dep)&&(!st||e.status===st));$("equipmentTable").innerHTML=table(["Réf. équipement","Codification","Nom de l’équipement","Entreprise","Type","Structure","Localisation","Statut","Actions"],data.map(e=>[ `<b>${esc(e.equipment_ref||"—")}</b>`,`<b>${esc(e.code)}</b>`,esc(e.name),esc(companyName(e.company_id)),e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process",esc(e.department),esc(e.location||"—"),badge(e.status),`${canManageEquipment(e)?`<button class="action-btn" data-editeq="${e.id}">Modifier</button>`:""}<button class="action-btn" data-eqhist="${e.id}">Historique</button>`]));$all("[data-editeq]").forEach(b=>b.onclick=()=>openEquipmentDialog(b.dataset.editeq));$all("[data-eqhist]").forEach(b=>b.onclick=()=>{const eq=db.equipment.find(e=>e.id===b.dataset.eqhist);const row=$("entryAdvancedSearch").querySelector(".search-row");if(row){row.querySelector(".entry-criterion").value="equipment";row.querySelector(".entry-criterion-value").value=eq?.code||"";}page("entries");renderEntries();});}
  function addSearchCriterion(){
    const row=document.createElement("div");row.className="search-row";row.innerHTML='<select class="entry-criterion"><option value="product">Nom du produit</option><option value="batch">N° de lot</option><option value="equipment">Équipement (nom ou codification)</option><option value="type">Type d’opération</option><option value="realizer">Nom du réalisateur</option><option value="status">Statut</option><option value="department">Structure</option><option value="description">Description</option><option value="attachment_ref">Référence document</option></select><input class="entry-criterion-value" type="search" placeholder="Saisir une valeur…"><button class="remove-criterion" type="button" data-remove-criterion aria-label="Supprimer le critère">×</button>';
    $("entryAdvancedSearch").appendChild(row);refreshCriterionRemoveButtons();row.querySelector(".entry-criterion-value").focus();
  }
  function refreshCriterionRemoveButtons(){const rows=$$("#entryAdvancedSearch .search-row");rows.forEach(r=>{const b=r.querySelector(".remove-criterion");b.disabled=rows.length===1;b.dataset.removeCriterion="true";});}
  function searchCriteriaMatch(entry){
    const rows=$$("#entryAdvancedSearch .search-row");
    return rows.every(row=>{const value=row.querySelector(".entry-criterion-value").value.trim().toLocaleLowerCase("fr");if(!value)return true;const field=row.querySelector(".entry-criterion").value;let haystack="";const map={operation_code:entry.operation_code,product:entry.product,batch:entry.batch,equipment:`${entry.equipment_name||""} ${entry.equipment_code||""}`,type:entry.type,realizer:entry.realizer_name,status:entry.status,department:entry.department,description:entry.description,attachment_ref:entry.attachment_ref};haystack=map[field]||"";return String(haystack).toLocaleLowerCase("fr").includes(value);});
  }
  function renderEntries(){
    const co=$("entryCompanyFilter").value,dep=$("entryDeptFilter").value,st=$("entryStatusFilter").value,typ=$("entryTypeFilter").value;
    const sortMode=$("entrySortMode")?.value||"start";
    const sortDate=e=>sortMode==="declaration"?(e.declaration_at||e.system_entered_at):(e.operation_start_at||e.performed_at);
    const data=visibleEntries().filter(e=>!e.register_id&&searchCriteriaMatch(e)&&(!co||e.company_id===co)&&(!dep||e.department===dep)&&(!st||e.status===st)&&(!typ||e.type===typ)).sort((a,b)=>new Date(sortDate(b))-new Date(sortDate(a)));
    const records=data.map(e=>{
      const actions=[];
      if(!e.realization_signed_at&&e.status!=="Annulé"&&currentUser.role==="collaborator"&&canSeeEntry(e))actions.push(`<button class="action-btn" data-realize="${e.id}">Signer réalisation</button>`);
      if(canVerifyStructure(e))actions.push(`<button class="action-btn primary" data-verify="${e.id}">Vérifier</button>`);
      if(e.verified_at&&!e.verified_by_qa_at&&e.status!=="Annulé"&&isQA()&&e.verified_by_id!==currentUser.id)actions.push(`<button class="action-btn" data-verifyqa="${e.id}">Vérification AQ</button>`);
      if(((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ")||(currentUser.role==="structure_verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"))&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-reject="${e.id}">Refuser / retourner</button>`);
      if(e.status==="Retourné pour correction"&&(e.created_by_id===currentUser.id||currentUser.role==="structure_verifier"&&canSeeDepartment(e.department,e.company_id)))actions.push(`<button class="action-btn" data-correct="${e.id}">Corriger</button>`);
      if(isQA()&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-cancel="${e.id}">Annuler</button>`);
      if(e.attachment)actions.push(`<button class="action-btn" data-attachment="${e.id}">Pièce jointe</button>`);
      actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);
      if(e.deleted){actions.length=0;actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);}else if(isAdmin())actions.push(`<button class="action-btn danger-btn" data-deleteentry="${e.id}">Supprimer</button>`);
      return {id:e.id,operation_code:e.operation_code||"—",company:companyName(e.company_id),declaration_date:datePart(e.declaration_at||e.system_entered_at),declaration_time:timePart(e.declaration_at||e.system_entered_at),start_date:datePart(e.operation_start_at||e.performed_at),start_time:timePart(e.operation_start_at||e.performed_at),end_date:datePart(e.operation_end_at),end_time:timePart(e.operation_end_at),equipment_name:e.equipment_name||"—",equipment_code:e.equipment_code||"—",department:e.department||"—",type:e.type||"—",cleaning_subtype:e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—",previous_product:e.previous_product||"—",previous_batch:e.previous_batch||"—",product:e.product||"—",batch:e.batch||"—",realizer_name:e.realizer_name||"—",status:e.status||"—",record_mode:e.record_mode||"A",cancellation_reason:e.cancellation_reason||"—",actions:actions.join(" ")};
    });
    const columns=[
      {key:"operation_code",label:"Identification opération"},{key:"company",label:"Entreprise"},
      {key:"declaration_date",label:"Date déclaration"},{key:"declaration_time",label:"Heure déclaration"},
      {key:"start_date",label:"Date début"},{key:"start_time",label:"Heure début"},
      {key:"end_date",label:"Date fin"},{key:"end_time",label:"Heure fin"},
      {key:"equipment_name",label:"Nom de l’équipement"},{key:"equipment_code",label:"Codification équipement"},
      {key:"department",label:"Structure"},{key:"type",label:"Type de registre"},{key:"record_mode",label:"Mode"},{key:"cleaning_subtype",label:"Nature du nettoyage"},
      {key:"previous_product",label:"Produit précédent"},{key:"previous_batch",label:"N° lot produit précédent"},{key:"product",label:"Produit"},{key:"batch",label:"N° de lot"},{key:"realizer_name",label:"Réalisateur"},
      {key:"status",label:"Statut",render:r=>badge(r.status)},{key:"cancellation_reason",label:"Motif annulation"},{key:"actions",label:"Actions",render:r=>r.actions}
    ];
    $("entriesTable").innerHTML=keyedTable(columns,records,"register-table");
    $all("[data-realize]").forEach(b=>b.onclick=()=>openSignature(b.dataset.realize,"realize"));
    $all("[data-verify]").forEach(b=>b.onclick=()=>openSignature(b.dataset.verify,"verify"));
    $all("[data-verifyqa]").forEach(b=>b.onclick=()=>openSignature(b.dataset.verifyqa,"verifyqa"));
    $all("[data-reject]").forEach(b=>b.onclick=()=>openReviewDialog(b.dataset.reject,"reject"));
    $all("[data-correct]").forEach(b=>b.onclick=()=>openReviewDialog(b.dataset.correct,"correct"));
    $all("[data-cancel]").forEach(b=>b.onclick=()=>openCancelDialog(b.dataset.cancel));
    $all("[data-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.detail));$all("[data-deleteentry]").forEach(b=>b.onclick=()=>logicallyDeleteEntry(b.dataset.deleteentry));
    $all("[data-attachment]").forEach(b=>b.onclick=()=>downloadAttachment(b.dataset.attachment));
  }
  let expandedAuditId=null;
  const AUDIT_FIELD_LABELS={
    status:"Statut",workflow_stage:"Étape du circuit",realizer_name:"Réalisateur",declared_by_name:"Déclarant",
    verified_by:"Vérificateur de la structure",verified_by_qa:"Vérificateur Assurance qualité",
    verified_at:"Date de vérification structure",verified_by_qa_at:"Date de vérification AQ",
    realization_signed_by:"Signataire de la réalisation",realization_signed_at:"Date de signature réalisation",
    performed_at:"Date de réalisation",actual_performed_at:"Date réelle de réalisation",declaration_at:"Date de déclaration",
    system_entered_at:"Date d'enregistrement système",operation_start_at:"Début de l'opération",operation_end_at:"Fin de l'opération",
    operation_duration_minutes:"Durée (minutes)",equipment_name:"Équipement",equipment_code:"Code équipement",
    equipment_status_before:"Statut équipement avant opération",final_status:"Statut final",initial_status:"Statut initial",
    product:"Produit",batch:"Numéro de lot",previous_product:"Produit précédent",previous_batch:"Lot précédent",
    previous_product_override_reason:"Justification du changement de produit précédent",description:"Description",
    observation:"Observation",clean_valid_until:"Fin de validité du nettoyage",cleaning_validity_days:"Validité (jours)",
    qa_comment:"Commentaire AQ",verification_comment:"Commentaire vérification",realization_comment:"Commentaire réalisation",
    reason:"Justification",active:"Actif",name:"Nom",code:"Code",department:"Structure",role:"Rôle",
    cleaning_subtype:"Type de nettoyage",late_entry:"Saisie tardive",late_justification:"Justification de saisie tardive"
  };
  function auditSafeValue(value,key=""){
    if(/password|secret|token|credential/i.test(key))return "•••••• (masqué)";
    if(Array.isArray(value))return value.map(v=>auditSafeValue(v));
    if(value&&typeof value==="object"){const out={};for(const [k,v] of Object.entries(value))out[k]=auditSafeValue(v,k);return out;}
    return value;
  }
  function auditFieldLabel(key){return AUDIT_FIELD_LABELS[key]||key.replace(/_/g," ").replace(/^./,s=>s.toUpperCase());}
  function auditValueText(key,value){
    if(value===null||value===undefined||value==="")return "—";
    if(/_id$/.test(key))return readableIdFor(value);
    if(typeof value==="boolean")return value?"Oui":"Non";
    if(/^(performed_at|actual_performed_at|declaration_at|system_entered_at|operation_start_at|operation_end_at|verified_at|verified_by_qa_at|realization_signed_at|clean_valid_until|created_at|updated_at|cancelled_at|previous_product_override_at)$/.test(key)&&typeof value==="string")return fmt(value);
    if(key==="workflow_stage")return ({realization:"Réalisation",structure_verification:"Vérification de la structure",qa_verification:"Vérification Assurance qualité",completed:"Circuit terminé",deleted:"Suppression logique"}[value]||String(value));
    if(key==="cleaning_subtype")return ({major:"Nettoyage majeur",minor:"Nettoyage mineur"}[value]||String(value));
    if(typeof value==="object")return JSON.stringify(auditSafeValue(value,key),null,2);
    return String(value);
  }
  function auditDiffHtml(a){
    const oldValue=auditSafeValue(a.old_value||{}),newValue=auditSafeValue(a.new_value||{});
    const oldObj=oldValue&&typeof oldValue==="object"&&!Array.isArray(oldValue)?oldValue:{},newObj=newValue&&typeof newValue==="object"&&!Array.isArray(newValue)?newValue:{};
    const keys=[...new Set([...Object.keys(oldObj),...Object.keys(newObj)])].filter(k=>JSON.stringify(oldObj[k])!==JSON.stringify(newObj[k]));
    if(!keys.length)return '<p class="audit-no-diff">Aucune différence détaillée disponible pour cet événement. '+esc(a.summary||"")+'</p>';
    return '<div class="audit-diff-wrap"><table class="audit-diff"><thead><tr><th>Information</th><th>Valeur précédente</th><th>Nouvelle valeur</th></tr></thead><tbody>'+
      keys.map(k=>'<tr><th>'+esc(auditFieldLabel(k))+'</th><td><pre>'+esc(auditValueText(k,oldObj[k]))+'</pre></td><td><pre>'+esc(auditValueText(k,newObj[k]))+'</pre></td></tr>').join("")+
      '</tbody></table></div>';
  }
  function renderAudit(){
    const auditTable=$("auditTable");if(!auditTable)return;
    const scoped=db.audit_events.filter(a=>{
      if(isAdmin())return true;
      const entry=db.entries.find(e=>e.id===a.record_id),equipment=db.equipment.find(e=>e.id===a.record_id),user=db.users.find(e=>e.id===a.record_id);
      const linkedCompany=entry?.company_id||equipment?.company_id||user?.company_id||a.company_id;
      const linkedDepartment=entry?.department||equipment?.department||user?.department||a.department;
      if(!currentUser?.company_id||linkedCompany!==currentUser.company_id)return false;
      if(linkedDepartment&&!canSeeDepartment(linkedDepartment,linkedCompany))return false;
      if(entry)return canSeeEntry(entry);if(equipment)return canSeeEquipment(equipment);
      return !!linkedCompany;
    });
    const setOptions=(id,values,label)=>{const el=$(id);if(!el)return;const previous=el.value;el.innerHTML='<option value="">'+label+'</option>'+values.map(v=>'<option value="'+esc(v)+'">'+esc(v)+'</option>').join("");if(values.includes(previous))el.value=previous;};
    setOptions("auditUserFilter",[...new Set(scoped.map(a=>a.actor_name).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"fr")),"Tous les utilisateurs");
    setOptions("auditActionFilter",[...new Set(scoped.map(a=>a.action_type||a.action).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"fr")),"Toutes les actions");
    setOptions("auditObjectFilter",[...new Set(scoped.map(a=>a.table_name).filter(Boolean))].sort((x,y)=>x.localeCompare(y,"fr")),"Tous les objets");
    const from=$("auditDateFrom")?.value||"",to=$("auditDateTo")?.value||"",user=$("auditUserFilter")?.value||"",action=$("auditActionFilter")?.value||"",object=$("auditObjectFilter")?.value||"",query=($("auditSearch")?.value||"").trim().toLocaleLowerCase("fr");
    const rows=scoped.filter(a=>{
      const date=new Date(a.timestamp||a.occurred_at||0),day=Number.isNaN(+date)?"":date.getFullYear()+"-"+String(date.getMonth()+1).padStart(2,"0")+"-"+String(date.getDate()).padStart(2,"0");
      if(from&&day<from)return false;if(to&&day>to)return false;
      if(user&&a.actor_name!==user)return false;if(action&&(a.action_type||a.action)!==action)return false;if(object&&a.table_name!==object)return false;
      const safeOld=JSON.stringify(auditSafeValue(a.old_value||{})),safeNew=JSON.stringify(auditSafeValue(a.new_value||{}));
      const haystack=[a.audit_ref,a.actor_name,a.action_type,a.action,a.table_name,auditRecordReference(a),a.summary,a.reason,safeOld,safeNew].join(" ").toLocaleLowerCase("fr");
      return !query||haystack.includes(query);
    }).sort((x,y)=>new Date(y.timestamp||y.occurred_at)-new Date(x.timestamp||x.occurred_at));
    const body=rows.map(a=>{
      const id=String(a.id||a.audit_ref||"").replace(/[^a-zA-Z0-9_-]/g,"");
      const expanded=expandedAuditId===a.id;
      const actionLabel=({INSERT:"Création",CREATE:"Création",UPDATE:"Modification",SIGN_OPERATION:"Signature / vérification",LOGICAL_DELETE_OPERATION:"Suppression logique",PARAMETRE_VALIDITE_NETTOYAGE:"Modification paramètre",MODIFICATION_FIN_VALIDITE_NETTOYAGE:"Modification validité nettoyage",IMPORT:"Import",EXPORT_BUSINESS_REGISTERS:"Export"}[a.action_type||a.action]||(a.action_type||a.action||"Action").replace(/_/g," "));
      const record=db.entries.find(e=>e.id===a.record_id),recordLabel=record?.operation_code||auditRecordReference(a);
      return '<tr class="audit-event-row"><td><b>'+esc(a.audit_ref||"—")+'</b><small>'+esc(a.table_name||"")+'</small></td><td>'+esc(fmt(a.timestamp||a.occurred_at))+'</td><td>'+esc(a.actor_name||"Système")+'</td><td><span class="audit-action">'+esc(actionLabel)+'</span></td><td><b>'+esc(recordLabel)+'</b><small>'+esc(a.summary||"")+'</small></td><td><button type="button" class="secondary audit-detail-btn" data-audit-toggle="'+esc(id)+'">'+(expanded?"Masquer":"Voir le détail")+'</button></td></tr>'+
      (expanded?'<tr class="audit-expanded-row"><td colspan="6"><div class="audit-expanded-content"><h4>Modifications et informations de traçabilité</h4>'+auditDiffHtml(a)+
      '<div class="audit-meta-grid"><div><span>Référence audit</span><b>'+esc(a.audit_ref||"—")+'</b></div><div><span>Date et heure système</span><b>'+esc(fmt(a.timestamp||a.occurred_at))+'</b></div><div><span>Utilisateur</span><b>'+esc(a.actor_name||"Système")+'</b></div><div><span>Entreprise / structure</span><b>'+esc(companyName(a.company_id))+' / '+esc(a.department||"—")+'</b></div><div><span>Justification</span><b>'+esc(a.reason||"—")+'</b></div><div><span>Résumé</span><b>'+esc(a.summary||"—")+'</b></div></div>'+
      '<details class="audit-technical"><summary>Données techniques originales (lecture seule)</summary><pre>'+esc(JSON.stringify(auditSafeValue(a),null,2))+'</pre></details></div></td></tr>':"");
    }).join("");
    auditTable.innerHTML=rows?'<table class="audit-main-table"><thead><tr><th>Référence audit / objet</th><th>Date et heure</th><th>Utilisateur</th><th>Action</th><th>Enregistrement concerné</th><th>Détail</th></tr></thead><tbody>'+body+'</tbody></table>':'<div class="empty">Aucun événement à afficher.</div>';
    auditTable.onclick=e=>{const button=e.target.closest("[data-audit-toggle]");if(!button)return;const row=button.closest("tr");const item=rows.length?scoped.find(x=>String(x.id||x.audit_ref||"").replace(/[^a-zA-Z0-9_-]/g,"")===button.dataset.auditToggle):null;expandedAuditId=item?.id===expandedAuditId?null:item?.id;renderAudit();};
    const count=$("auditResultCount");if(count)count.textContent=rows.length+" événement(s) affiché(s) sur "+scoped.length;
  }
  function openEquipmentDialog(id=null){
    const existing=id?db.equipment.find(x=>x.id===id):null;
    if(existing&&!canManageEquipment(existing)){toast("Modification réservée au vérificateur de la structure ou à l’administrateur.");return;}
    if(!existing&&!(isAdmin()||currentUser?.role==="structure_verifier"||isModerator())){toast("Ajout réservé au vérificateur de structure ou à l’administrateur.");return;}
    const form=$("equipmentForm");
    form.querySelector('input[type="hidden"][name="id"]')?.remove();
    form.querySelector('input[type="hidden"][name="company_id"]')?.remove();
    form.reset();fillOptions();
    $("equipmentDialogTitle").textContent=existing?"Modifier un équipement":"Nouvel équipement";
    if(existing){
      const hidden=document.createElement("input");hidden.type="hidden";hidden.name="id";hidden.value=existing.id;form.appendChild(hidden);
      form.elements.company_id.value=existing.company_id;
      populateEquipmentStructureOptions(existing.company_id,existing.department);
      for(const k of ["code","name","department","equipment_type","location","manufacturer","serial","status"])if(form.elements[k])form.elements[k].value=existing[k]??"";
    }else{
      const companyId=isAdmin()?(form.elements.company_id.value||db.companies[0]?.id):currentUser.company_id;
      form.elements.company_id.value=companyId||"";
      populateEquipmentStructureOptions(companyId,currentUser?.department||"");
      form.elements.department.value=currentUser?.department||form.elements.department.value;
    }
    const companyField=$("equipmentCompanyField");
    if(isAdmin()){
      companyField.classList.remove("hidden");form.elements.company_id.disabled=false;
    }else{
      companyField.classList.add("hidden");form.elements.company_id.disabled=true;
      const hiddenCompany=document.createElement("input");hiddenCompany.type="hidden";hiddenCompany.name="company_id";hiddenCompany.value=existing?.company_id||currentUser.company_id;form.appendChild(hiddenCompany);
    }
    $("equipmentDialog").showModal();
  }
  async function saveEquipment(e){
    e.preventDefault();
    const form=e.target,d=Object.fromEntries(new FormData(form).entries()),id=d.id||null,existing=id?db.equipment.find(x=>x.id===id):null;
    d.code=String(d.code||"").trim();d.name=String(d.name||"").trim();d.department=String(d.department||"").trim();
    d.company_id=existing?.company_id||(isAdmin()?d.company_id:(currentUser?.company_id||d.company_id));
    if(existing&&!canManageEquipment(existing)){toast("Droit de modification insuffisant.");return;}
    if(!existing&&!(isAdmin()||currentUser?.role==="structure_verifier"||isModerator())){toast("Droit d’ajout insuffisant.");return;}
    if(!d.code||!d.name||!d.company_id||!d.department){toast("Renseigne le code, la désignation, l’entreprise et la structure.");return;}
    if(!db.companies.some(c=>c.id===d.company_id)){toast("Entreprise inconnue. Actualise le formulaire puis réessaie.");return;}
    if(!["process","measurement"].includes(d.equipment_type)){toast("Type d’équipement invalide.");return;}
    const structure=db.structures.find(x=>x.company_id===d.company_id&&x.name===d.department&&x.active!==false);
    if(!structure){toast("Aucune structure active ne correspond à cette entreprise. Vérifie le référentiel des structures.");return;}
    if(!isAdmin()&&(structure.id!==currentUser?.structure_id||d.company_id!==currentUser?.company_id)){toast("Tu ne peux gérer que les équipements de ta propre entreprise et de ta structure.");return;}
    const validStatuses=["Disponible","Propre","Sale","En maintenance","Hors service","En attente de qualification"];
    if(d.status&&!validStatuses.includes(d.status)){toast("Statut d’équipement invalide.");return;}
    if(db.equipment.some(x=>x.id!==id&&x.company_id===d.company_id&&String(x.code||"").trim().toLocaleLowerCase("fr")===d.code.toLocaleLowerCase("fr"))){toast("Ce code équipement existe déjà dans cette entreprise.");return;}
    const now=new Date().toISOString();
    const payload={...d,id:existing?.id||localId(),equipment_ref:existing?.equipment_ref||nextReadableReference("EQ"),structure_id:structure.id,company_id:d.company_id,created_at:existing?.created_at||now,updated_at:now};
    if(existing){const old={...existing};Object.assign(existing,payload);audit("UPDATE","equipment",id,`Modification équipement ${payload.code}.`,old,payload);}
    else{db.equipment.push(payload);audit("CREATE","equipment",payload.id,`Création équipement ${payload.code}.`,null,payload);}
    saveDB();$("equipmentDialog").close();form.reset();refreshAll();toast(existing?"Équipement modifié localement.":"Équipement enregistré localement.");
  }
  function toggleLateEntryFields(){const on=$("lateEntryCheckbox")?.checked;$("lateJustificationField")?.classList.toggle("hidden",!on);const reason=$("entryForm")?.elements.late_justification;if(reason)reason.required=!!on;}
  function syncCleaningType(){const show=$("entryType")?.value==="Nettoyage équipement",field=$("cleaningSubtypeField");field?.classList.toggle("hidden",!show);const radios=$$("#entryForm input[name=cleaning_subtype]");radios.forEach((r,i)=>{r.required=show&&i===0;if(!show)r.checked=false;});}
  function toLocalInputValue(date){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  function updateOperationEndFromDuration(){const startValue=$("entryPerformedAt").value,raw=$("entryDurationValue")?.value??"",n=raw===""?null:Number(raw),unit=$("entryDurationUnit")?.value||"minutes",duration=n===null?null:n*(unit==="hours"?60:1),endInput=$("entryOperationEndAt");$("entryDuration").value=duration===null?"":String(duration);if(!endInput)return;if(duration!==null&&Number.isFinite(duration)&&duration>=0&&startValue){const start=new Date(startValue);if(!Number.isNaN(+start)){start.setMinutes(start.getMinutes()+duration);endInput.value=toLocalInputValue(start);endInput.readOnly=true;return;}}endInput.readOnly=false;}
  function effectiveOperationDate(e){const actual=e.operation_start_at||e.performed_at;const value=e.late_entry?(e.operation_end_at||actual||e.declaration_at||e.system_entered_at):(e.operation_end_at||e.declaration_at||actual||e.system_entered_at);return new Date(value);}
  function previousProductFor(equipmentId,referenceDate,excludeId=null){const ref=new Date(referenceDate);return db.entries.filter(x=>!x.deleted&&x.equipment_id===equipmentId&&x.id!==excludeId&&x.type!=="Nettoyage équipement"&&x.status!=="Annulé"&&(x.product||x.batch)&&effectiveOperationDate(x)<ref).sort((a,b)=>effectiveOperationDate(b)-effectiveOperationDate(a))[0]||null;}
  function refreshPreviousProductPreview(){const eqId=$("entryEquipment")?.value,when=$("entryPerformedAt")?.value,prev=eqId&&when?previousProductFor(eqId,new Date(when)):null;const field=$("previousProductField");if(!field)return;field.classList.toggle("hidden",$("entryType").value!=="Nettoyage équipement");$("previousProductPreview").textContent=prev?`${prev.product||"Produit non renseigné"} – Lot : ${prev.batch||"Non renseigné"}`:"Aucune opération précédente avec produit/lot identifié.";field.dataset.previousId=prev?.id||"";}
  function togglePreviousProductOverride(){const on=$("changePreviousProduct").checked;$("previousProductOverrideFields").classList.toggle("hidden",!on);$("previousProductOverrideReason").required=on;$("previousProductOverrideName").required=on;}
  function openEntryDialog(){const allowed=visibleEquipment().filter(e=>!isQA()||e.equipment_type==="measurement");if(!allowed.length){toast("Aucun équipement n'est encore référencé dans votre structure.");return;}$("entryForm").reset();const nowLocal=toLocalInputValue(new Date());$("entryForm").elements.performed_at.value=nowLocal;$("entryForm").elements.operation_end_at.value="";$("entryOperationEndAt").readOnly=false;$("entryDurationValue").value="";$("entryDurationUnit").value="minutes";$("entryDuration").value="";$("changePreviousProduct").checked=false;$("previousProductOverrideFields").classList.add("hidden");togglePreviousProductOverride();fillOptions();syncEntryDepartment();syncMeasuredValueField();syncCleaningType();toggleLateEntryFields();refreshPreviousProductPreview();$("entryDialog").showModal();}
  function syncEntryDepartment(){const id=$("entryEquipment").value,eq=db.equipment.find(x=>x.id===id);if($("entryDepartment"))$("entryDepartment").value=eq?.department||currentUser?.department||"";syncMeasuredValueField();}
  function syncMeasuredValueField(){const eq=db.equipment.find(x=>x.id===$("entryEquipment").value);const field=$("measuredValueField");if(field)field.classList.toggle("hidden",eq?.equipment_type!=="measurement");}
  async function saveEntry(e){e.preventDefault();const form=e.target,d=Object.fromEntries(new FormData(form).entries()),eq=db.equipment.find(x=>x.id===d.equipment_id);if(!eq||!canSeeEquipment(eq)){toast("Équipement hors de votre périmètre d'habilitation.");return;}
    const start=new Date(d.performed_at);let end=d.operation_end_at?new Date(d.operation_end_at):null;const durationRaw=String($("entryDurationValue")?.value??"");const durationMinutes=durationRaw===""?null:Number(d.operation_duration_minutes);if(durationMinutes!==null&&(!Number.isFinite(durationMinutes)||durationMinutes<0)){toast("La durée de l’opération doit être un nombre positif ou égal à zéro.");return;}if(durationMinutes!==null){end=new Date(start.getTime()+durationMinutes*60000);d.operation_end_at=toLocalInputValue(end);}else if(!d.operation_end_at){end=null;}
    if(!d.performed_at||Number.isNaN(+start)||start>new Date()){toast("La date et l’heure de début doivent être renseignées et ne peuvent pas être dans le futur.");return;}if(end&& (Number.isNaN(+end)||end<start||end>new Date())){toast("La date/heure de fin doit être postérieure ou égale au début et ne peut pas être dans le futur. Vérifiez la durée sélectionnée.");return;}
    if(d.type==="Nettoyage équipement"&&!d.cleaning_subtype){toast("La nature du nettoyage doit être sélectionnée : mineur (partiel) ou majeur (complet).");return;}
    const late=!!form.elements.late_entry.checked;if(late&&!String(d.late_justification||"").trim()){toast("La justification de l’enregistrement tardif est obligatoire.");return;}if(!late)d.late_justification="";
    const measuredText=String(d.measured_value||"").trim().replace(",",".");const numericWithOptionalUnit=measuredText.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:\s*[^\d].*)?$/i);if(numericWithOptionalUnit&&Number(numericWithOptionalUnit[1])<0){toast("La valeur mesurée numérique ne peut pas être inférieure à 0.");return;}
    if(eq.equipment_type!=="measurement")delete d.measured_value;if(isQA()&&eq.equipment_type!=="measurement"){toast("L’Assurance qualité peut réaliser uniquement des opérations sur les équipements de mesure.");return;}
    if(["Hors service","En maintenance","En attente de qualification"].includes(eq.status)&&d.type.toLowerCase().includes("utilisation")){toast("Utilisation bloquée : statut équipement incompatible.");return;}
    delete d.attachment_file;delete d.actual_performed_at;const file=$("attachmentFile").files[0];let attachment=null;if(file){if(file.size>MAX_FILE){toast("Fichier trop volumineux : taille maximale 1 Mo.");return;}attachment={name:file.name,type:file.type||"application/octet-stream",size:file.size,data:await readFile(file)};}
    const enteredAt=new Date(),startISO=start.toISOString(),endISO=end?end.toISOString():null,qaMeasurement=isQA()&&eq.equipment_type==="measurement";const item={id:localId(),operation_code:nextOperationCode(enteredAt,eq.company_id||currentUser.company_id||db.companies[0].id),...d,realizer_name:currentUser.full_name,department:eq.department,equipment_code:eq.code,equipment_name:eq.name,equipment_type:eq.equipment_type||"process",performed_at:startISO,operation_start_at:startISO,operation_end_at:endISO,declaration_at:new Date(d.declaration_at||enteredAt).toISOString(),actual_performed_at:startISO,late_entry:late,late_justification:d.late_justification||"",system_entered_at:enteredAt.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,created_by_id:currentUser.id,created_by_name:currentUser.full_name,created_at:enteredAt.toISOString(),cleaning_subtype:d.cleaning_subtype||"",company_id:eq.company_id||currentUser.company_id||db.companies[0].id,record_mode:db.settings.company_structure?.[`${eq.company_id||currentUser.company_id||db.companies[0].id}::${eq.department}`]?.main_register_mode||"A",status:qaMeasurement?"Réalisation signée – vérification non requise":"Brouillon",workflow_stage:qaMeasurement?"completed":"realization",verification_exempt:qaMeasurement,equipment_status_before:eq.status,attachment};
    if(qaMeasurement){item.realization_signed_at=enteredAt.toISOString();item.realization_signed_by_id=currentUser.id;item.realization_signed_by=currentUser.full_name;item.realization_comment="Opération réalisée par l’Assurance qualité sur un équipement de mesure – vérification non requise selon le circuit de vérification défini dans l’application.";}
    if(d.type==="Nettoyage équipement") {const previous=previousProductFor(eq.id,startISO);item.previous_product=previous?.product||"";item.previous_batch=previous?.batch||"";item.previous_operation_id=previous?.id||null;if($("changePreviousProduct").checked){const reason=$("previousProductOverrideReason").value.trim();if(!reason||!$("previousProductOverrideName").value.trim()){toast("Le nom du produit précédent et la justification du changement sont obligatoires.");return;}item.previous_product=$("previousProductOverrideName").value.trim();item.previous_batch=$("previousProductOverrideBatch").value.trim();item.previous_product_override=true;item.previous_product_override_reason=reason;item.previous_product_override_by=currentUser.full_name;item.previous_product_override_at=enteredAt.toISOString();}}    db.entries.unshift(item);const isMajorCleaning=d.type==="Nettoyage équipement"&&d.cleaning_subtype==="major"&&!qaMeasurement;if(d.final_status&&d.final_status!=="Sans objet"&&!isMajorCleaning)eq.status=d.final_status;if(isMajorCleaning){const days=cleaningDays(item.company_id,item.department);const valid=new Date(endISO||startISO);valid.setDate(valid.getDate()+days);valid.setHours(23,59,59,999);item.clean_last_major_at=endISO;item.clean_valid_until=valid.toISOString();item.cleaning_validity_days=days;}
    audit("INSERT","entries",item.id,`Déclaration ${item.type} – ${item.department} – ${item.batch||"sans lot"}${item.measured_value?" – valeur mesurée : "+item.measured_value:""}`,null,{...item,attachment:item.attachment?{name:item.attachment.name,size:item.attachment.size}:null});$("entryDialog").close();form.reset();refreshAll();toast(qaMeasurement?"Opération enregistrée. Réalisation AQ signée ; vérification non requise.":"Opération déclarée. Signature du réalisateur requise.");}
  function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
  function openSignature(id,action){
    activeEntry=db.entries.find(e=>e.id===id);if(!activeEntry||!canSeeEntry(activeEntry)||activeEntry.status==="Annulé")return;if(activeEntry.verification_exempt&&action!=="realize"){toast("Cette opération est exemptée de vérification selon le rôle Assurance qualité sur équipement de mesure.");return;}
    if(action==="verify"&&!canVerifyStructure(activeEntry)){toast("Seuls les vérificateurs habilités de cette entreprise et de cette structure peuvent vérifier l’opération.");return;}
    signatureAction=action;
    const titles={realize:"Signer la réalisation",verify:"Vérification du superviseur de structure",verifyqa:"Vérification Assurance qualité"};
    $("signatureTitle").textContent=titles[action]||titles.realize;
    $("signatureEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department} · ${activeEntry.realizer_name}`;
    $("signatureForm").reset();$("signatureDialog").showModal();
  }
  async function submitSignature(e){
 e.preventDefault();if(!activeEntry)return;const password=String(e.target.elements.password.value||""),comment=String(e.target.elements.comment.value||"").trim();if(!password){toast("Le mot de passe est obligatoire pour confirmer la signature.");return;}if(String(currentUser.password||"")!==password){toast("Mot de passe incorrect : signature refusée.");return;}
 const now=new Date().toISOString(),stage=signatureAction==="realize"?"realization":signatureAction==="verify"?"structure_verification":"qa_verification",old={...activeEntry};
 if(stage==="realization"){if(currentUser.role!=="collaborator"||!canSeeEntry(activeEntry)||activeEntry.realization_signed_at||!["Brouillon","Retourné pour correction"].includes(activeEntry.status)){toast("La signature de réalisation est réservée à un collaborateur habilité de la structure, avant toute signature de réalisation.");return;}activeEntry.realization_signed_at=now;activeEntry.realization_signed_by_id=currentUser.id;activeEntry.realization_signed_by=currentUser.full_name;activeEntry.realization_comment=comment;activeEntry.status="En attente de vérification structure";activeEntry.workflow_stage="structure_verification";}
 else if(stage==="structure_verification"){if(!canVerifyStructure(activeEntry)){toast("Vérification réservée au superviseur habilité de la structure.");return;}activeEntry.verified_at=now;activeEntry.verified_by=currentUser.full_name;activeEntry.verified_by_id=currentUser.id;activeEntry.verification_comment=comment;activeEntry.status="En attente de vérification AQ";activeEntry.workflow_stage="qa_verification";}
 else {if(!isQA()||!canSeeEntry(activeEntry)||activeEntry.status!=="En attente de vérification AQ"||!activeEntry.verified_at){toast("Vérification finale réservée à l’Assurance qualité après vérification de la structure.");return;}activeEntry.verified_by_qa_at=now;activeEntry.verified_by_qa=currentUser.full_name;activeEntry.verified_by_qa_id=currentUser.id;activeEntry.qa_comment=comment;activeEntry.status="Opération vérifiée AQ";activeEntry.workflow_stage="completed";}
 audit("SIGN_OPERATION","entries",activeEntry.id,`Signature ${stage} – ${activeEntry.operation_code}.`,old,{...activeEntry});saveDB();$("signatureDialog").close();refreshAll();toast(stage==="qa_verification"?"Opération vérifiée par l’Assurance qualité.":stage==="structure_verification"?"Vérification de la structure effectuée. En attente de l’AQ.":"Réalisation signée, en attente de vérification.");
}
  function logicallyDeleteEntry(id){
    if(!isAdmin()){toast("Suppression réservée à l’administrateur.");return;}
    const entry=db.entries.find(x=>x.id===id);if(!entry||entry.deleted)return;
    const reason=prompt("Motif obligatoire de suppression logique de l’opération "+(entry.operation_code||id)+" :");
    if(reason===null)return;const detail=String(reason).trim();if(!detail){toast("Le motif est obligatoire. Aucune modification effectuée.");return;}
    const old={...entry},now=new Date().toISOString();entry.status_before_deletion=entry.status;entry.deleted=true;entry.deleted_at=now;entry.deleted_by=currentUser.full_name;entry.deleted_by_id=currentUser.id;entry.deletion_reason=detail;entry.status="Supprimé logiquement";entry.workflow_stage="deleted";
    audit("LOGICAL_DELETE_OPERATION","entries",entry.id,"Suppression logique de "+(entry.operation_code||entry.id)+".",old,{...entry},detail);saveDB();refreshAll();toast("Opération supprimée logiquement. L’enregistrement et son historique sont conservés.");
  }
  function openCancelDialog(id){
    if(!isQA()&&currentUser?.role!=="structure_verifier"){toast("L’annulation est réservée à l’AQ ou au vérificateur habilité de la structure.");return;}
    activeEntry=db.entries.find(e=>e.id===id);if(!activeEntry||activeEntry.status==="Annulé"||!canSeeEntry(activeEntry)||(!isQA()&&(!canVerifyStructure(activeEntry)||!activeEntry.realization_signed_at)))return;
    $("cancelEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;
    $("cancelForm").reset();$("cancelDialog").showModal();
  }
  async function submitCancellation(e){
 e.preventDefault();if(!activeEntry||!canSeeEntry(activeEntry)||(!isQA()&&!(canVerifyStructure(activeEntry)&&activeEntry.realization_signed_at))){toast("Tu n’es pas habilité à annuler cette opération.");return;}const reason=String(e.target.elements.reason.value||"").trim(),detail=String(e.target.elements.detail.value||"").trim();if(!reason){toast("Sélectionnez un motif d’annulation.");return;}if(!sameCompany(activeEntry)){toast("Opération hors de ton entreprise.");return;}
 const old={...activeEntry},now=new Date().toISOString();activeEntry.status="Annulé";activeEntry.workflow_stage="cancelled";activeEntry.cancelled_at=now;activeEntry.cancelled_by=currentUser.full_name;activeEntry.cancelled_by_id=currentUser.id;activeEntry.cancellation_reason=reason;activeEntry.cancellation_detail=detail;audit("CANCEL_OPERATION","entries",activeEntry.id,`Annulation de ${activeEntry.operation_code} : ${reason}.`,old,{...activeEntry},detail);saveDB();$("cancelDialog").close();refreshAll();toast("Opération annulée. Elle reste conservée dans le registre et l’audit trail.");
}
  function openReviewDialog(id,action){activeEntry=db.entries.find(x=>x.id===id);if(!activeEntry)return;reviewAction=action;$("reviewDialogTitle").textContent=action==="reject"?"Refus et retour pour correction":"Correction de l’opération";$("reviewReasonLabel").classList.toggle("hidden",action==="correct");$("reviewDescriptionLabel").classList.toggle("hidden",action!=="correct");$("reviewForm").elements.reason.required=action==="reject";$("reviewForm").elements.corrected_description.required=action==="correct";$("reviewForm").elements.corrected_performed_at.required=action==="correct";$("reviewForm").reset();if(action==="correct"){for(const key of ["corrected_description","corrected_product","corrected_batch","corrected_measured_value","corrected_observation","corrected_attachment_ref","corrected_performed_at"]){if($("reviewForm").elements[key])$("reviewForm").elements[key].value=key==="corrected_performed_at"?new Date(activeEntry.performed_at).toISOString().slice(0,16):(activeEntry[key.replace("corrected_","")]||"");}}$("reviewEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;$("reviewDialog").showModal();}
  async function submitReview(e){
 e.preventDefault();if(!activeEntry)return;const reason=String(e.target.elements.reason.value||"").trim(),old={...activeEntry},now=new Date().toISOString();
 if(reviewAction==="reject"){
  if(!reason){toast("Le motif du refus est obligatoire.");return;}
  const allowed=(activeEntry.workflow_stage==="realization"&&currentUser.role==="collaborator"&&canSeeEntry(activeEntry)&&!activeEntry.realization_signed_at)||(activeEntry.workflow_stage==="structure_verification"&&canVerifyStructure(activeEntry))||(activeEntry.workflow_stage==="qa_verification"&&isQA()&&canSeeEntry(activeEntry));
  if(!allowed){toast("Tu n’es pas habilité à retourner cette opération à cette étape.");return;}
  activeEntry.rejected_at=now;activeEntry.rejected_by=currentUser.full_name;activeEntry.rejected_by_id=currentUser.id;activeEntry.rejected_stage=activeEntry.workflow_stage;activeEntry.rejection_reason=reason;activeEntry.status="Retourné pour correction";activeEntry.workflow_stage="correction";audit("REJECT_OPERATION","entries",activeEntry.id,`Retour pour correction de ${activeEntry.operation_code}.`,old,{...activeEntry},reason);saveDB();$("reviewDialog").close();refreshAll();toast("Opération retournée pour correction.");return;
 }
 const description=String(e.target.elements.corrected_description.value||"").trim(),performed=e.target.elements.corrected_performed_at.value;if(!description||!performed){toast("La description et la date/heure corrigées sont obligatoires.");return;}if(new Date(performed)>new Date()){toast("La date de réalisation corrigée ne peut pas être dans le futur.");return;}if(activeEntry.workflow_stage!=="correction"||activeEntry.declared_by_id!==currentUser.id){toast("Seul le réalisateur initial peut corriger cette opération.");return;}
 const oldValues={description:activeEntry.description,product:activeEntry.product,batch:activeEntry.batch,measured_value:activeEntry.measured_value,observation:activeEntry.observation,attachment_ref:activeEntry.attachment_ref,operation_start_at:activeEntry.operation_start_at};
 activeEntry.correction_history=[...(activeEntry.correction_history||[]),{at:now,by:currentUser.full_name,reason:reason||activeEntry.rejection_reason,previous:oldValues}];activeEntry.description=description;activeEntry.product=e.target.elements.corrected_product.value.trim();activeEntry.batch=e.target.elements.corrected_batch.value.trim();activeEntry.measured_value=e.target.elements.corrected_measured_value.value.trim();activeEntry.observation=e.target.elements.corrected_observation.value.trim();activeEntry.attachment_ref=e.target.elements.corrected_attachment_ref.value.trim();activeEntry.operation_start_at=new Date(performed).toISOString();activeEntry.performed_at=activeEntry.operation_start_at;activeEntry.realization_signed_at=null;activeEntry.realization_signed_by_id=null;activeEntry.realization_signed_by=null;activeEntry.verified_at=null;activeEntry.verified_by=null;activeEntry.verified_by_id=null;activeEntry.verified_by_qa_at=null;activeEntry.verified_by_qa=null;activeEntry.verified_by_qa_id=null;activeEntry.rejected_at=null;activeEntry.rejected_by=null;activeEntry.rejected_stage=null;activeEntry.rejection_reason=null;activeEntry.status="Brouillon";activeEntry.workflow_stage="realization";audit("CORRECT_OPERATION","entries",activeEntry.id,`Correction de ${activeEntry.operation_code}; circuit de signature réinitialisé.`,old,{...activeEntry});saveDB();$("reviewDialog").close();refreshAll();toast("Correction enregistrée localement avec historique. Le circuit de signature recommence.");
}
  function downloadAttachment(id){const e=db.entries.find(x=>x.id===id);if(!e?.attachment)return;const a=document.createElement("a");a.href=e.attachment.data;a.download=e.attachment.name;a.click();}
  function showDetail(id){
    const e=db.entries.find(x=>x.id===id);if(!e)return;
    const field=(label,value)=>`<div class="detail-item"><span>${label}</span><b>${esc(value||"—")}</b></div>`;
    const section=(title,content)=>`<section class="detail-section"><h4>${title}</h4><div class="detail-grid">${content}</div></section>`;
    let html=section("Identification",field("Identification de l’opération",e.operation_code||"—")+field("Entreprise",companyName(e.company_id))+field("Structure",e.department)+field("Type de registre",e.type)+field("Date et heure de déclaration",fmt(e.declaration_at||e.operation_start_at||e.performed_at))+field("Date et heure de début",fmt(e.operation_start_at||e.performed_at))+field("Date et heure de fin",fmt(e.operation_end_at))+field("Durée de l’opération",e.operation_duration_minutes?`${Math.floor(Number(e.operation_duration_minutes)/60)} h ${Number(e.operation_duration_minutes)%60} min`:"—")+field("Type de nettoyage",e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—")+field("Fin de validité du nettoyage",fmt(e.clean_valid_until))+field("Nom de l’équipement",e.equipment_name)+field("Codification équipement",e.equipment_code)+field("Catégorie équipement",e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process")+field("Valeur mesurée",e.measured_value)+field("Produit",e.product)+field("N° de lot",e.batch)+field("Produit précédent",e.previous_product||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.product||"—")+field("N° de lot du produit précédent",e.previous_batch||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.batch||"—")+field("Justification changement produit précédent",e.previous_product_override_reason||"—")+field("Nom du réalisateur",e.realizer_name)+field("Vérification requise",e.verification_exempt?"Non – AQ réalisatrice sur équipement de mesure":"Oui")+field("Enregistrement tardif",e.late_entry?"Oui":"Non")+field("Saisie système",fmt(e.system_entered_at))+field("Déclarant",e.declared_by_name||e.created_by_name)+field("Justification saisie tardive",e.late_justification));
    html+=section("Compte rendu",`<div class="detail-item detail-wide"><span>Description / opération réalisée</span><p>${esc(e.description||"—")}</p></div><div class="detail-item detail-wide"><span>Observation</span><p>${esc(e.observation||"—")}</p></div>`+field("Statut initial",e.initial_status)+field("Statut final",e.final_status)+field("Référence document",e.attachment_ref));
    const signatureLine=(stageName,title,by,at)=>`<div class="signature-line"><div class="signature-level"><span>${stageName}</span><b>${title}</b></div><div class="signature-person"><span>Signataire</span><b>${esc(by||"En attente")}</b></div><div class="signature-date"><span>Date</span><b>${esc(fmt(at))}</b></div></div>`;
    html+=`<section class="detail-section"><h4>Circuit de signature</h4><div class="signature-list">${signatureLine("Niveau 1","Réalisation",e.realization_signed_by,e.realization_signed_at)}${signatureLine("Niveau 2","Vérification de la structure",e.verification_exempt?"Non requise":e.verified_by,e.verified_at)}${signatureLine("Niveau 3","Vérification Assurance qualité",e.verification_exempt?"Non requise":e.verified_by_qa,e.verified_by_qa_at)}</div></section>`;
    html+=section("Statut de l’opération",field("Statut actuel",e.status));
    if(e.rejected_at)html+=section("Historique du retour pour correction",field("Étape concernée",e.rejected_stage)+field("Retourné par",e.rejected_by)+field("Date",fmt(e.rejected_at))+`<div class="detail-item detail-wide"><span>Motif</span><p>${esc(e.rejection_reason||"—")}</p></div>`);
    if(e.correction_history?.length)html+=section("Historique des corrections",e.correction_history.map((c,i)=>field(`Version ${i+1}`,`${fmt(c.at)} – ${c.by} – ${c.reason}`)+field(`Ancienne description V${i+1}`,c.old_value?.description||"—")+field(`Ancien signataire réalisation V${i+1}`,c.old_value?.signatures?.realization?.by||"—")+field(`Ancien vérificateur structure V${i+1}`,c.old_value?.signatures?.structure?.by||"—")+field(`Ancien vérificateur AQ V${i+1}`,c.old_value?.signatures?.qa?.by||"—")).join(""));
    if(e.status==="Annulé")html+=section("Annulation",field("Motif",e.cancellation_reason)+field("Annulée par",e.cancelled_by)+field("Date d’annulation",fmt(e.cancelled_at))+`<div class="detail-item detail-wide"><span>Justification</span><p>${esc(e.cancellation_detail||"—")}</p></div>`);
    if(e.attachment)html+=section("Pièce jointe",field("Nom du fichier",e.attachment.name)+field("Taille",`${Math.round(e.attachment.size/1024)} Ko`)+`<div class="detail-item detail-wide"><button class="secondary" id="detailDownloadAttachment">Télécharger la pièce jointe</button></div>`);
    $("detailContent").innerHTML=html;const acts=[];if(!e.verification_exempt&&e.status!=="Annulé"){if(!e.realization_signed_at&&e.created_by_id===currentUser.id)acts.push(`<button class="primary" id="detailRealize">Signer la réalisation</button>`);if(canVerifyStructure(e))acts.push(`<button class="primary" id="detailVerify">Vérifier</button>`);if(e.verified_at&&!e.verified_by_qa_at&&isQA()&&e.realization_signed_by_id!==currentUser.id&&e.verified_by_id!==currentUser.id)acts.push(`<button class="primary" id="detailVerifyQA">Vérifier (AQ)</button>`);if((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ")||(currentUser.role==="structure_verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"))acts.push(`<button class="danger-btn" id="detailReject">Refuser / retourner</button>`);}if(isQA()&&e.type==="Nettoyage équipement"&&e.cleaning_subtype==="major"&&(e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ"))acts.push(`<button class="secondary" id="editCleanValidity">Modifier la date de fin de validité</button>`);acts.unshift(`<button class="secondary" id="detailExportPdf">Exporter les détails en PDF</button>`);$("detailActions").innerHTML=acts.join("");if($("detailExportPdf"))$("detailExportPdf").onclick=()=>exportEntryDetailPdf(id);if($("detailRealize"))$("detailRealize").onclick=()=>{ $("detailDialog").close();openSignature(id,"realize");};if($("detailVerify"))$("detailVerify").onclick=()=>{$("detailDialog").close();openSignature(id,"verify");};if($("detailVerifyQA"))$("detailVerifyQA").onclick=()=>{$("detailDialog").close();openSignature(id,"verifyqa");};if($("detailReject"))$("detailReject").onclick=()=>{$("detailDialog").close();openReviewDialog(id,"reject");};if($("editCleanValidity"))$("editCleanValidity").onclick=()=>editCleanValidity(id);if(e.attachment)$("detailDownloadAttachment").onclick=()=>downloadAttachment(id);$("detailDialog").showModal();
  }
  function exportEntryDetailPdf(id){
    const e=db.entries.find(x=>x.id===id);if(!e||!canSeeEntry(e))return;
    const detail=$("detailContent").innerHTML;const w=window.open("","_blank");
    if(!w){toast("Autorisez les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Détails ${esc(e.operation_code||"")}</title><style>
      @page{size:A4 portrait;margin:7mm}*{box-sizing:border-box}body{font:8px Arial,sans-serif;color:#1d2b3a;margin:0}
      h1{font-size:13px;color:#142b45;margin:0 0 2mm}.subtitle{font-size:7px;color:#718096;margin-bottom:3mm}
      #fitPage{width:100%;transform-origin:top left}.detail-content{display:block}
      .detail-section{border:1px solid #dce4ec;border-radius:4px;padding:4px;margin:0 0 4px;break-inside:avoid}
      .detail-section h4{font-size:8px;color:#2764a5;margin:0 0 3px}
      .detail-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:3px}
      .detail-item{background:#f6f8fa;padding:3px;border-radius:2px;min-width:0;overflow-wrap:anywhere}
      .detail-item span{display:block;font-size:6.5px;color:#718096;margin-bottom:1px}
      .detail-item b,.detail-item p{font-size:7px;line-height:1.15;overflow-wrap:anywhere;white-space:pre-wrap;margin:0}
      .detail-wide{grid-column:1/-1}.signature-list{display:grid;gap:3px}
      .signature-line{display:grid;grid-template-columns:1fr 1fr 1fr;gap:4px;border:1px solid #dce4ec;padding:3px;border-radius:3px}
      .signature-line span{display:block;font-size:6px;color:#718096}.signature-line b{font-size:7px}
      .detail-item button{display:none}.footer{margin-top:3mm;border-top:1px solid #ddd;padding-top:2mm;font-size:6.5px;color:#718096}
      @media print{html,body{width:100%;height:auto}#fitPage{break-inside:avoid}}
    </style></head><body><main id="fitPage"><h1>E-Logbook GMP – Fiche détaillée de l’opération</h1><div class="subtitle">${esc(e.operation_code||"—")} · Entreprise : ${esc(companyName(e.company_id))} · Généré le ${esc(fmt(new Date()))} · Généré par ${esc(currentUser.full_name)}</div><div class="detail-content">${detail}</div><div class="footer">Document extrait de QUALEXA E-Logbook.</div></main><script>
      window.onload=()=>{const page=document.getElementById('fitPage');const available=1050;const natural=page.scrollHeight;const scale=Math.min(1,available/natural);page.style.transform='scale('+scale+')';page.style.width=(100/scale)+'%';setTimeout(()=>window.print(),150);};
    </script></body></html>`);
    w.document.close();audit("EXPORT_PDF_DETAIL","entries",e.id,`Export PDF A4 sur une page – ${e.operation_code||e.id}`);
  }
  function getArchive(){return {application:"E-Logbook GMP",version:"9.0",mode:"Local – stockage navigateur",exported_at:new Date().toISOString(),exported_by:currentUser?.full_name||"—",notice:"Export généré depuis QUALEXA E-Logbook.",users:db.users,companies:db.companies,equipment:db.equipment,entries:db.entries,audit_events:db.audit_events,operation_counters:db.operation_counters||{},settings:db.settings||{cleaning_validity_days:7,company_structure:{}}};}
  function download(name,content,type){const blob=new Blob([content],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}
  function exportJson(){download(`elogbook_archive_${new Date().toISOString().slice(0,10)}.json`,JSON.stringify(getArchive(),null,2),"application/json");audit("EXPORT","archive","local", "Export JSON local");}
  const CSV_COLUMNS=[
    ["Date et heure de déclaration","declaration_datetime"],["Date de début","start_date"],["Heure de début","start_time"],["Date de fin","end_date"],["Heure de fin","end_time"],["Structure","department"],
    ["Codification équipement","equipment_code"],["Nom de l’équipement","equipment_name"],["Catégorie équipement","equipment_type_label"],
    ["Type d’opération","type"],["Sous-type de nettoyage","cleaning_subtype_label"],["Produit précédent","previous_product"],["N° de lot du produit précédent","previous_batch"],["Produit","product"],["N° de lot","batch"],["Nom du réalisateur","realizer_name"],
    ["Valeur mesurée","measured_value"],["Description / opération réalisée","description"],["Observation","observation"],["Référence document / pièce jointe","attachment_ref"],["Statut initial","initial_status"],["Statut final","final_status"],
    ["Statut de l’opération","status"],["Vérification requise","verification_exempt"],["Réalisateur – signataire","realization_signed_by"],["Date signature réalisation","realization_signed_at"],["Vérificateur structure","verified_by"],["Date vérification structure","verified_at"],["Vérificateur AQ","verified_by_qa"],["Date vérification AQ","verified_by_qa_at"],["Motif d’annulation","cancellation_reason"],["Justification annulation","cancellation_detail"],["Annulée par","cancelled_by"],["Date d’annulation","cancelled_at"],["Enregistrement tardif","late_entry"],["Horodatage de saisie système","system_entered_at"],["Déclarant","declared_by_name"],["Justification saisie tardive","late_justification"],["Retour pour correction par","rejected_by"],["Date du retour","rejected_at"],["Étape du refus","rejected_stage"],["Motif du refus","rejection_reason"],["Nombre de corrections","correction_count"],["Identification de l’opération","operation_code"]
  ];
  const NECESSARY_EXPORT_COLUMNS=[
    ["Date et heure de déclaration","declaration_datetime"],["Produit précédent","previous_product"],["N° de lot du produit précédent","previous_batch"],["Date de début","start_date"],["Heure de début","start_time"],
    ["Type d’opération","type"],["Description / opération réalisée","description"],["Produit","product"],["N° de lot","batch"],["Valeur mesurée","measured_value"],["Réalisateur","realizer_name"],["Vérificateur structure","verified_by"],["Vérificateur AQ","verified_by_qa"],["Observation","observation"],["Identification de l’opération","operation_code"]
  ];
  function entryEquipmentType(e){return e.equipment_type||db.equipment.find(q=>q.id===e.equipment_id||q.code===e.equipment_code)?.equipment_type||"process";}
  function exportColumns(mode="complete",equipmentType=null,entries=[]){const base=mode==="necessary"?NECESSARY_EXPORT_COLUMNS:CSV_COLUMNS;const hasMeasurement=equipmentType==="measurement"||(!equipmentType&&entries.some(e=>entryEquipmentType(e)==="measurement"));return base.filter(c=>c[1]!=="measured_value"||hasMeasurement);}
  function csvValue(e,key){const start=e.operation_start_at||e.performed_at,end=e.operation_end_at,decl=e.declaration_at||e.system_entered_at||e.created_at;if(key==="equipment_type_label")return e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process";if(key==="cleaning_subtype_label")return e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"";if(key==="start_date")return datePart(start);if(key==="start_time")return timePart(start);if(key==="end_date")return datePart(end);if(key==="end_time")return timePart(end);if(key==="declaration_datetime")return decl?fmt(decl):"";if(key==="correction_count")return e.correction_history?.length||0;if(key==="late_entry")return e.late_entry?"Oui":"Non";if(key==="verification_exempt")return e.verification_exempt?"Non requise":"Requise";if(key==="measured_value"&&entryEquipmentType(e)!=="measurement")return "";return e[key]??"";}
  function csvContent(entries,equipmentType=null,mode="complete"){const cols=exportColumns(mode,equipmentType,entries);const rows=[cols.map(c=>c[0]),...entries.map(e=>cols.map(c=>csvValue(e,c[1])))];return "\ufeff"+rows.map(r=>r.map(v=>'"'+String(v??"").replace(/"/g,'""').replace(/\r?\n/g," ")+'"').join(";")).join("\r\n");}
  function selectedExportMode(){return $("exportMode")?.value||"complete";}
  function exportCsv(){const entries=dateFilteredEntries(visibleEntries());if(!entries)return;download(`elogbook_operations_${selectedExportMode()}_${new Date().toISOString().slice(0,10)}.csv`,csvContent(entries,null,selectedExportMode()),"text/csv;charset=utf-8");audit("EXPORT_CSV","entries","local",`Export CSV ${selectedExportMode()} de ${entries.length} opération(s)`);}
  function dateFilteredEntries(entries){const from=$("exportStartDate").value,to=$("exportEndDate").value;if(from&&to&&from>to){toast("La date de début doit être antérieure ou égale à la date de fin.");return null;}return entries.filter(e=>{const d=new Date(e.performed_at);const day=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;return (!from||day>=from)&&(!to||day<=to);});}
  function fillExportEquipmentOptions(){const sel=$("csvEquipmentSelect");if(!sel)return;const old=sel.value;sel.innerHTML='<option value="">Tous les équipements</option>'+visibleEquipment().sort((a,b)=>a.code.localeCompare(b.code,"fr")).map(e=>`<option value="${esc(e.id)}">${esc(e.code)} – ${esc(e.name)}</option>`).join("");if([...sel.options].some(o=>o.value===old))sel.value=old;}
  function equipmentEntries(eq,entries){return entries.filter(e=>e.equipment_id===eq.id||e.equipment_code===eq.code);}
  function exportSelectedEquipmentCsv(){const id=$("csvEquipmentSelect").value;if(!id){toast("Sélectionnez un équipement.");return;}const eq=db.equipment.find(e=>e.id===id);if(!eq||!canSeeEquipment(eq))return;const filtered=dateFilteredEntries(visibleEntries());if(!filtered)return;const rows=equipmentEntries(eq,filtered);download(`registre_${safeFile(eq.code)}_${new Date().toISOString().slice(0,10)}.csv`,csvContent(rows,eq.equipment_type,selectedExportMode()),"text/csv;charset=utf-8");audit("EXPORT_CSV_EQUIPEMENT","equipment",eq.id,`Export CSV ${eq.code} : ${rows.length} opération(s)`);$("reportExportMessage").textContent=`CSV créé pour ${eq.code} (${rows.length} opération(s)).`;}
  function safeFile(s){return String(s||"equipement").normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-zA-Z0-9_-]+/g,"_").replace(/^_+|_+$/g,"")||"equipement";}
  function crc32(bytes){let c=~0;for(const b of bytes){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xEDB88320:0);}return (~c)>>>0;}
  function zipStore(files){const enc=new TextEncoder(),local=[],central=[];let offset=0;const now=new Date(),time=((now.getHours()<<11)|(now.getMinutes()<<5)|(Math.floor(now.getSeconds()/2)))&0xffff,date=(((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate())&0xffff;
    for(const f of files){const name=enc.encode(f.name),data=typeof f.content==="string"?enc.encode(f.content):f.content,crc=crc32(data);const h=new Uint8Array(30+name.length),v=new DataView(h.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint16(10,time,true);v.setUint16(12,date,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);v.setUint16(28,0,true);h.set(name,30);local.push(h,data);
      const c=new Uint8Array(46+name.length),cv=new DataView(c.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);cv.setUint16(10,0,true);cv.setUint16(12,time,true);cv.setUint16(14,date,true);cv.setUint32(16,crc,true);cv.setUint32(20,data.length,true);cv.setUint32(24,data.length,true);cv.setUint16(28,name.length,true);cv.setUint16(30,0,true);cv.setUint16(32,0,true);cv.setUint16(34,0,true);cv.setUint16(36,0,true);cv.setUint32(38,0,true);cv.setUint32(42,offset,true);c.set(name,46);central.push(c);offset+=h.length+data.length;}
    const centralSize=central.reduce((n,x)=>n+x.length,0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(4,0,true);ev.setUint16(6,0,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);ev.setUint16(20,0,true);return new Blob([...local,...central,end],{type:"application/zip"});}
  async function exportAllEquipmentCsvZip(){const filtered=dateFilteredEntries(visibleEntries());if(!filtered)return;const equipments=visibleEquipment().slice().sort((a,b)=>a.code.localeCompare(b.code,"fr"));const files=equipments.map(eq=>({name:`${safeFile(eq.code)}_${safeFile(eq.name)}.csv`,content:csvContent(equipmentEntries(eq,filtered),eq.equipment_type,selectedExportMode())}));if(!files.length){toast("Aucun équipement accessible à exporter.");return;}const blob=zipStore(files),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=`registres_par_equipement_${new Date().toISOString().slice(0,10)}.zip`;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);audit("EXPORT_CSV_ZIP","equipment","all",`Export de ${files.length} fichier(s) CSV par équipement`);$("reportExportMessage").textContent=`Archive ZIP créée : ${files.length} fichier(s) CSV, ${filtered.length} opération(s) dans la période.`;}
  function exportPdfReport(){
    const filtered=dateFilteredEntries(visibleEntries());if(!filtered)return;
    const selected=$("csvEquipmentSelect").value,mode=selectedExportMode();
    const eqs=visibleEquipment().filter(e=>!selected||e.id===selected).sort((a,b)=>a.code.localeCompare(b.code,"fr"));
    const groups=eqs.map(eq=>({eq,rows:equipmentEntries(eq,filtered)}));
    const from=$("exportStartDate").value||"Début non précisé",to=$("exportEndDate").value||"Fin non précisée";
    const content=groups.map(({eq,rows})=>{const columns=exportColumns(mode,eq.equipment_type,rows);return `<section class="equipment-report"><h2>${esc(eq.code)} – ${esc(eq.name)}</h2><p>Structure : ${esc(eq.department)} · Type : ${eq.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process"}</p>${rows.length?`<table><thead><tr>${columns.map(c=>`<th>${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${rows.map(e=>`<tr>${columns.map(c=>`<td>${esc(csvValue(e,c[1])||"—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`:`<p>Aucune opération pour cet équipement sur la période.</p>`}</section>`;}).join("");
    const w=window.open("","_blank");if(!w){toast("Autorisez les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registres E-Logbook GMP</title><style>@page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{font:8px Arial;color:#172b3d}h1{font-size:16px;margin:0 0 5px}h2{font-size:11px;margin:12px 0 3px;color:#174d78}.meta{font-size:8px;color:#4b6072;margin-bottom:10px}.equipment-report{margin-bottom:14px;break-inside:auto}table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:5px}th,td{border:1px solid #cbd5df;padding:3px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eaf0f5;font-size:7px}td{font-size:7px}.footer{margin-top:12px;font-size:7px;color:#647789}</style></head><body><h1>E-Logbook GMP – Extraction des registres (${mode==="necessary"?"nécessaire":"complète"})</h1><div class="meta">Période : ${esc(from)} au ${esc(to)} · Généré le : ${esc(fmt(new Date()))} · Généré par : ${esc(currentUser.full_name)} · ${filtered.length} opération(s)</div>${content}<p class="footer">Document extrait du registre QUALEXA E-Logbook.</p><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();audit("EXPORT_PDF","entries","local",`Extraction PDF ${mode} – ${filtered.length} opération(s)`);$("reportExportMessage").textContent="Rapport A4 ouvert dans une nouvelle fenêtre. Choisissez « Enregistrer au format PDF » dans la boîte d’impression.";
  }
  function applyArchive(a){let users=Array.isArray(a.users)?a.users.filter(u=>u.username!=="admin"&&u.id!=="local-admin"):[];users.unshift({...adminSeed});const equipment=a.equipment||[];const entries=(a.entries||[]).map(e=>{const eq=equipment.find(x=>x.id===e.equipment_id)||e.equipment||{};return {...e,department:e.department||eq.department||"Production",equipment_code:e.equipment_code||eq.code||"—",equipment_name:e.equipment_name||eq.name||"",realizer_name:e.realizer_name||e.created_by_name||"Non renseigné",realization_signed_at:e.realization_signed_at||e.signed_at||null,realization_signed_by:e.realization_signed_by||e.signed_by||null,realization_signed_by_id:e.realization_signed_by_id||e.signed_by_id||null,verified_by:e.verified_by||e.verified_by_name||null};});db={users,equipment,entries,audit_events:Array.isArray(a.audit_events)?a.audit_events:[],operation_counters:a.operation_counters||{},settings:{cleaning_validity_days:7,company_structure:{},...(a.settings||{})},companies:Array.isArray(a.companies)&&a.companies.length?a.companies:[{id:"company-default",name:"Entreprise par défaut"}]};saveDB();loadDB();}
  function importLocalFile(e){const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const a=JSON.parse(reader.result);if(!Array.isArray(a.equipment)||!Array.isArray(a.entries))throw new Error("Format d'archive non reconnu.");if(!confirm("Cet import remplacera toutes les données locales. Continuer ?"))return;applyArchive(a);audit("IMPORT","archive","local",`Import fichier ${file.name}`);refreshAll();toast("Archive importée.");}catch(err){toast("Import impossible : "+err.message);}finally{e.target.value="";}};reader.readAsText(file);}

  function saveCleaningValiditySetting(){if(!(isAdmin()||isModerator()))return;const companyId=$("settingsCompany").value,department=$("settingsDepartment").value;if(isModerator()&&(companyId!==currentUser.company_id||department!==currentUser.department)){toast("Paramétrage limité à votre entreprise et votre structure.");return;}const raw=$("cleaningValidityDays").value;if(raw.trim()===""){toast("Saisis une durée comprise entre 0 et 365 jours.");$("cleaningValidityDays").focus();return;}const days=Number(raw);if(!Number.isInteger(days)||days<0||days>365){toast("La durée doit être un nombre entier compris entre 0 et 365 jours.");$("cleaningValidityDays").focus();return;}db.settings.company_structure=db.settings.company_structure||{};const key=`${companyId}::${department}`,old=db.settings.company_structure[key]||{cleaning_validity_days:7};db.settings.company_structure[key]={...old,cleaning_validity_days:days};audit("PARAMETRE_VALIDITE_NETTOYAGE","settings",key,`Durée de validité du nettoyage majeur modifiée – ${companyName(companyId)} / ${department}`,old,db.settings.company_structure[key],`Paramètre modifié par ${currentUser.full_name}`);saveDB();toast(`Durée de validité enregistrée : ${days} jour(s) pour ${companyName(companyId)} / ${department}.`);}
function saveMainRegisterMode(){if(!(isAdmin()||isModerator()))return;const companyId=$("settingsCompany").value,department=$("settingsDepartment").value,mode=$("mainRegisterMode")?.value;if(!["A","B"].includes(mode)){toast("Sélectionne le mode A ou B.");return;}if(isModerator()&&(companyId!==currentUser.company_id||department!==currentUser.department)){toast("Paramétrage limité à votre entreprise et votre structure.");return;}db.settings.company_structure=db.settings.company_structure||{};const key=companyId+"::"+department,old=db.settings.company_structure[key]||{};db.settings.company_structure[key]={...old,main_register_mode:mode};audit("CONFIGURE_MAIN_REGISTER_MODE","settings",key,"Mode "+mode+" configuré pour le registre principal – "+companyName(companyId)+" / "+department,old,db.settings.company_structure[key]);saveDB();toast("Mode "+mode+" enregistré pour le registre principal.");}
  function editCleanValidity(id){if(!isQA()){toast("Seule l’Assurance qualité peut modifier cette date.");return;}const entry=db.entries.find(x=>x.id===id),eq=db.equipment.find(x=>x.id===entry?.equipment_id);if(!entry||!eq||!(entry.status==="Opération vérifiée AQ"||entry.status==="Vérifié AQ")){toast("La date peut être ajustée après la vérification finale AQ.");return;}const current=(eq.clean_valid_until||entry.clean_valid_until||"").slice(0,10);const value=prompt("Nouvelle date de fin de validité (AAAA-MM-JJ) :",current);if(value===null)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(new Date(value).getTime())){toast("Date invalide.");return;}const old=eq.clean_valid_until||entry.clean_valid_until||null;eq.clean_valid_until=new Date(value+"T23:59:59").toISOString();entry.clean_valid_until=eq.clean_valid_until;entry.clean_validity_modified_by=currentUser.full_name;entry.clean_validity_modified_at=new Date().toISOString();audit("MODIFICATION_FIN_VALIDITE_NETTOYAGE","equipment",eq.id,`Date de fin de validité modifiée pour ${eq.code}`,{clean_valid_until:old},{clean_valid_until:eq.clean_valid_until,by:currentUser.full_name},"Modification par Assurance qualité");saveDB();refreshAll();showDetail(id);}
