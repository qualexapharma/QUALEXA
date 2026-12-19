(() => {
  const $ = id => document.getElementById(id);
  const DEPARTMENTS = ["Production", "Maintenance", "Contrôle qualité", "Métrologie", "Utilité", "Gestion de stock"];
  const USER_DEPARTMENTS = [...DEPARTMENTS, "Assurance qualité"];
  const TYPES = ["Utilisation équipement", "Nettoyage équipement", "Nettoyage local", "Line Clearance", "Fabrication", "Conditionnement", "Intervention maintenance", "Maintenance préventive", "Maintenance corrective", "Étalonnage", "Vérification métrologique", "Utilités – relevé", "Utilisation instrument CQ", "Intervention qualité", "Autre"];
  const LOCAL_KEY = "elogbook_local_gmp_v3";
  const CLOUD_MODE = true;
  const MAX_FILE = 1024 * 1024;
  const $all = sel => [...document.querySelectorAll(sel)];
  const $$ = sel => [...document.querySelectorAll(sel)];
  const localId = () => crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = d => d ? new Date(d).toLocaleString("fr-FR") : "—";
  const datePart = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";
  const timePart = d => d ? new Date(d).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "—";
  const toast = msg => { const el=$("toast"), modal=document.querySelector("dialog:modal"); if(modal && !modal.contains(el)) modal.appendChild(el); else if(!modal && el.parentElement!==document.body) document.body.appendChild(el); el.textContent=msg; el.classList.add("show"); clearTimeout(el._hideTimer); el._hideTimer=setTimeout(()=>{el.classList.remove("show");if(el.parentElement!==document.body)document.body.appendChild(el);},3800); };
  let db = { users: [], equipment: [], entries: [], audit_events: [], operation_counters: {}, settings: { cleaning_validity_days: 7, company_structure: {} }, companies: [{id:"company-default",name:"Entreprise par défaut"}], structures:[], registers:[], operation_events:[], inventory_items:[], inventory_movements:[], inventory_movement_signatures:[] }, currentUser = null, activeEntry = null, signatureAction = "realize";
  const adminSeed = { id:"local-admin", username:"admin", password:"adminadmin", full_name:"Administrateur", role:"admin", level:"admin", department:"Toutes les structures", company_id:"*", active:true };

  function loadDB(){
    try { let raw=localStorage.getItem(LOCAL_KEY)||localStorage.getItem("elogbook_local_gmp_v2");if(!raw)raw=localStorage.getItem("elogbook_local_gmp_v1");const saved=JSON.parse(raw||"null"); if(saved&&typeof saved==="object") db={users:Array.isArray(saved.users)?saved.users:[],equipment:saved.equipment||[],entries:saved.entries||[],audit_events:saved.audit_events||[],operation_counters:saved.operation_counters||{},settings:{cleaning_validity_days:7,company_structure:{},...(saved.settings||{})},companies:Array.isArray(saved.companies)&&saved.companies.length?saved.companies:[{id:"company-default",name:"Entreprise par défaut"}]}; else db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}]}; }
    catch { db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}]}; }
    db.users=db.users.filter(u=>u.username!=="admin" && u.id!=="local-admin");
    db.users.unshift({...adminSeed});
    // Migrate older local records without changing their content.
    const normalizeDepartment = d => ({"Production LCQ":"Production","Laboratoire CQ":"Contrôle qualité","Contrôle Qualité":"Contrôle qualité","Utilités":"Utilité","Assurance Qualité":"Assurance qualité"}[d]||d||"Production");
    db.equipment.forEach(e=>{e.department=normalizeDepartment(e.department);if(!e.equipment_type)e.equipment_type="process";});
    db.users.forEach(u=>{if(u.role!=="admin")u.department=normalizeDepartment(u.department);if(u.department==="Assurance qualité"){u.level="qa";u.role="quality_assurance";}});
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
    db.users.forEach(u=>{if(u.role!=="admin"&&!u.company_id)u.company_id=defaultCompany;});
    db.equipment.forEach(e=>{if(!e.company_id)e.company_id=defaultCompany;});
    db.entries.forEach(e=>{if(!e.company_id)e.company_id=db.equipment.find(q=>q.id===e.equipment_id)?.company_id||defaultCompany;});
    db.settings=db.settings||{};db.settings.company_structure=db.settings.company_structure||{};
    if(db.settings.cleaning_validity_days&&!Object.keys(db.settings.company_structure).length){for(const co of db.companies)for(const dep of DEPARTMENTS)db.settings.company_structure[`${co.id}::${dep}`]={cleaning_validity_days:Number(db.settings.cleaning_validity_days)||7};}
    assignMissingOperationCodes();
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
  function nextOperationCode(dateValue=new Date(),companyId="company-default") {db.operation_counters=db.operation_counters||{};const month=operationMonthKey(dateValue),key=operationCounterKey(companyId,month);db.operation_counters[key]=(Number(db.operation_counters[key])||0)+1;return `${month}-${String(db.operation_counters[key]).padStart(5,"0")}`;}
  function saveDB(){
    if(CLOUD_MODE) return;
    localStorage.setItem(LOCAL_KEY,JSON.stringify(db));
  }
  const isAdmin = () => currentUser?.role === "admin";
  const isQA = () => currentUser?.level === "qa" || currentUser?.role === "quality_assurance";
  const isVerifier = () => currentUser?.level === "verifier" || currentUser?.level === "moderator" || isQA();
  const isModerator = () => currentUser?.level === "moderator" || currentUser?.role === "structure_moderator";
  const companyName = id => id==="*"?"Toutes les entreprises":(db.companies.find(c=>c.id===id)?.name || "Entreprise par défaut");
  const sameCompany = obj => isAdmin() || obj?.company_id === currentUser?.company_id;
  const canManageUsers = () => isAdmin() || isModerator();
  const canManageScopedUser = u => isAdmin() || (isModerator() && u.company_id===currentUser.company_id && u.department===currentUser.department && u.role!=="admin");
  function cleaningDays(companyId,department){return Number(db.settings.company_structure?.[`${companyId}::${department}`]?.cleaning_validity_days||7);}
  const canSeeDepartment = (d,companyId=null) => isAdmin() || (sameCompany({company_id:companyId}) && (isQA() || currentUser?.department===d));
  const canSeeEquipment = e => sameCompany(e) && canSeeDepartment(e.department,e.company_id);
  const canSeeEntry = e => sameCompany(e) && canSeeDepartment(e.department || e.equipment?.department,e.company_id);
  const canVerifyStructure = e => !!e && currentUser?.level==="verifier" && currentUser?.role!=="admin" && sameCompany(e) && currentUser.company_id===e.company_id && currentUser.department===e.department && e.status==="En attente de vérification structure" && !!e.realization_signed_at && !e.verified_at && e.realization_signed_by_id!==currentUser.id && !e.verification_exempt;
  const roleLabel = u => u.role==="admin" ? "Administrateur" : u.level==="qa" ? "Assurance qualité – Vérificateur AQ" : u.level==="moderator" ? `Modérateur – ${u.department} – ${companyName(u.company_id)}` : `${u.level==="verifier"?"Vérificateur":"Collaborateur"} – ${u.department} – ${companyName(u.company_id)}`;
  function audit(action, table, id, summary, oldValue=null, newValue=null, reason=""){
    const entry=table==="entries"?db.entries.find(e=>e.id===id):null;
    const equipment=table==="equipment"?db.equipment.find(e=>e.id===id):null;
    const user=table==="users"?db.users.find(u=>u.id===id):null;
    const companyId=entry?.company_id||equipment?.company_id||user?.company_id||(table==="settings"?String(id).split("::")[0]:null)||(table==="companies"?id:null)||(!isAdmin()?currentUser?.company_id:null);
    const department=entry?.department||equipment?.department||user?.department||(table==="settings"?String(id).split("::")[1]||null:null)||(!isAdmin()?currentUser?.department:null);
    db.audit_events.unshift({id:localId(),occurred_at:new Date().toISOString(),timestamp:new Date().toISOString(),actor_id:currentUser?.id,actor_name:currentUser?.full_name||"Système",action,action_type:action,table_name:table,record_id:id,company_id:companyId,department,operation_id:entry?.operation_code||(table==="entries"?id:null),summary,old_value:oldValue,new_value:newValue,reason}); saveDB();
  }
  function showLanding(){ $("landingView").classList.remove("hidden");$("loginView").classList.add("hidden");$("appView").classList.add("hidden"); }
  function showLogin(msg=""){ $("landingView").classList.add("hidden");$("loginView").classList.remove("hidden");$("appView").classList.add("hidden");$("loginMessage").textContent=msg; }
  function showApp(){ $("landingView").classList.add("hidden");$("loginView").classList.add("hidden");$("appView").classList.remove("hidden"); }
  function canAccessStock(){return !!currentUser;}
  function page(name){ if(name==="stock"&&!canAccessStock()){toast("Accès réservé à la Gestion de stock, à l’Assurance qualité ou à l’administrateur.");return;} if(name==="users"&&!canManageUsers()){toast("Accès réservé à l’administrateur ou au modérateur de structure.");return;} if(name==="export"&&!(isAdmin()||currentUser?.level==="verifier"||isQA())){toast("Accès réservé aux rôles habilités.");return;} const target=$(name+"Page");$all(".page").forEach(p=>p.classList.add("hidden"));target.classList.remove("hidden");target.classList.remove("page-enter");void target.offsetWidth;target.classList.add("page-enter");$all(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===name));$("pageTitle").textContent=({dashboard:"Vue générale",equipment:"Équipements",entries:"Registres & opérations",audit:"Audit trail",stock:"Gestion de stock",export:"Exports & rapports",users:"Paramètres"})[name]; }
  async function apiFetch(path, options={}){
    const response=await fetch(path,{...options,credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})}});
    const payload=await response.json().catch(()=>({}));
    if(!response.ok){const error=new Error(payload.error||`Erreur serveur (${response.status}).`);error.status=response.status;throw error;}
    return payload;
  }
  async function loadCloudData(){
    const data=await apiFetch("/api/data");
    db={
      users:Array.isArray(data.users)?data.users:[],
      equipment:Array.isArray(data.equipment)?data.equipment:[],
      entries:Array.isArray(data.entries)?data.entries:[],
      audit_events:Array.isArray(data.audit_events)?data.audit_events:[],
      operation_counters:{},
      settings:{cleaning_validity_days:7,company_structure:{}},
      companies:Array.isArray(data.companies)?data.companies:[],
      structures:Array.isArray(data.structures)?data.structures:[],
      registers:Array.isArray(data.registers)?data.registers:[],
      operation_events:Array.isArray(data.operation_events)?data.operation_events:[],
      inventory_items:Array.isArray(data.inventory_items)?data.inventory_items:[],
      inventory_movements:Array.isArray(data.inventory_movements)?data.inventory_movements:[],
      inventory_movement_signatures:Array.isArray(data.inventory_movement_signatures)?data.inventory_movement_signatures:[]
    };
    // Reconstitue les informations d'équipement utilisées par l'interface historique.
    for(const entry of db.entries){
      const equipment=db.equipment.find(item=>item.id===entry.equipment_id);
      if(equipment){entry.equipment_code=entry.equipment_code||equipment.code;entry.equipment_name=entry.equipment_name||equipment.name;entry.equipment=equipment;}
      if(!entry.realizer_name)entry.realizer_name=entry.created_by_name||"Non renseigné";
    }
    return db;
  }
  async function restoreCloudSession(){
    try{
      currentUser=await apiFetch("/api/me");
      await loadCloudData();
      showApp();setUserHeader();refreshAll();page("dashboard");
    }catch(error){
      currentUser=null;
      showLanding();
    }
  }

  function openConsultingModal(){ $("consultingModal").classList.remove("hidden");document.body.classList.add("consulting-modal-open");$("consultingMessage").textContent="";setTimeout(()=>$("consultingForm").querySelector('input[name="lastName"]').focus(),40); }
  function closeConsultingModal(){ $("consultingModal").classList.add("hidden");document.body.classList.remove("consulting-modal-open"); }
  async function submitConsultingRequest(e){
    e.preventDefault();
    const form=$("consultingForm"),button=form.querySelector('[type="submit"]'),message=$("consultingMessage");
    const data=Object.fromEntries(new FormData(form).entries());
    data.consent=form.elements.consent.checked;
    button.disabled=true;message.textContent="Envoi de votre demande…";message.className="";
    try{
      const result=await apiFetch("/api/consulting-request",{method:"POST",body:JSON.stringify(data)});
      form.reset();message.textContent=result.message||"Votre demande a bien été envoyée. Merci.";message.className="success";
    }catch(error){
      message.textContent=error.message||"L'envoi a échoué. Réessayez dans quelques instants.";message.className="error";
    }finally{button.disabled=false;}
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


  // ---------------------------------------------------------
  // CONFIGURABLE BUSINESS REGISTERS AND CENTRAL INVENTORY UI
  // ---------------------------------------------------------
  function editBusinessRegister(id){
    const r=db.registers.find(x=>x.id===id);if(!r)return;
    if(!isAdmin()&&(!isModerator()||r.structure_id!==currentUser.structure_id)){toast("Modification hors de ton périmètre.");return;}
    $("registerEditingId").value=r.id;$("registerCompany").value=r.company_id;fillRegisterConfiguration();$("registerStructure").value=r.structure_id;
    $("registerName").value=r.name;$("registerDescription").value=r.description||"";$("registerMode").value=r.record_mode;$("registerRequiresEquipment").checked=!!r.requires_equipment;$("registerActive").checked=!!r.active;
    $("registerFieldsEditor").innerHTML="";(r.fields||[]).forEach(addRegisterFieldRow);
    $("businessRegisterForm").querySelector('button[type="submit"]').textContent="Enregistrer les modifications";
    $("businessRegisterForm").scrollIntoView({behavior:"smooth",block:"center"});
  }
  async function createBusinessRegister(e){
    e.preventDefault();const fields=readRegisterFields();
    if(!fields.length||fields.some(x=>!x.label||!x.key)){toast("Définis au moins un champ avec son libellé et son identifiant.");return;}
    try{
      const id=$("registerEditingId").value;
      const payload={company_id:$("registerCompany").value,structure_id:$("registerStructure").value,name:$("registerName").value,description:$("registerDescription").value,record_mode:$("registerMode").value,requires_equipment:$("registerRequiresEquipment").checked,active:$("registerActive").checked,fields};
      if(id)await apiFetch(`/api/registers/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify(payload)});
      else await apiFetch("/api/registers",{method:"POST",body:JSON.stringify(payload)});
      await loadCloudData();$("registerEditingId").value="";$("registerName").value="";$("registerDescription").value="";$("registerRequiresEquipment").checked=false;$("registerActive").checked=true;$("businessRegisterForm").querySelector('button[type="submit"]').textContent="Créer le registre";$("registerFieldsEditor").innerHTML="";addRegisterFieldRow({label:"Nom du produit vrac",key:"produit_vrac",type:"text",required:true});addRegisterFieldRow({label:"Numéro de lot",key:"numero_lot",type:"text",required:true});refreshAll();toast(id?"Registre métier modifié.":"Registre métier créé.");
    }catch(error){toast(error.message);}
  }
  function businessScopeRows(rows){return (rows||[]).filter(x=>isAdmin()||x.company_id===currentUser?.company_id);}
  function addRegisterFieldRow(field={}){
    const host=$("registerFieldsEditor");if(!host)return;
    const row=document.createElement("div");row.className="form-grid register-field-row";
    row.innerHTML=`<label>Libellé *<input class="register-field-label" required value="${esc(field.label||"")}" placeholder="Ex. : Numéro de lot"></label>
      <label>Identifiant *<input class="register-field-key" required value="${esc(field.key||"")}" placeholder="ex. numero_lot"></label>
      <label>Type<select class="register-field-type"><option value="text">Texte</option><option value="textarea">Texte long</option><option value="number">Nombre</option><option value="date">Date</option><option value="datetime-local">Date et heure</option><option value="select">Liste de choix</option><option value="checkbox">Case à cocher</option></select></label>
      <label>Options (séparées par ;)<input class="register-field-options" value="${esc((field.options||[]).join(";"))}" placeholder="Option 1;Option 2"></label>
      <label class="inline-check"><input class="register-field-required" type="checkbox" ${field.required?"checked":""}> Obligatoire</label>
      <button type="button" class="secondary remove-register-field">Supprimer</button>`;
    row.querySelector(".register-field-type").value=field.type||"text";
    row.querySelector(".remove-register-field").onclick=()=>row.remove();
    host.appendChild(row);
  }
  function readRegisterFields(){
    const rows=[...$("registerFieldsEditor").querySelectorAll(".register-field-row")];
    return rows.map(row=>{
      const label=row.querySelector(".register-field-label").value.trim();
      const key=(row.querySelector(".register-field-key").value.trim()||label).toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"_").replace(/^_|_$/g,"");
      return {label,key,type:row.querySelector(".register-field-type").value,required:row.querySelector(".register-field-required").checked,options:row.querySelector(".register-field-options").value.split(";").map(x=>x.trim()).filter(Boolean)};
    });
  }
  function fillRegisterConfiguration(){
    const companies=isAdmin()?db.companies:db.companies.filter(x=>x.id===currentUser?.company_id);
    $("registerCompany").innerHTML=companies.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
    const companyId=$("registerCompany").value||companies[0]?.id;
    const structures=db.structures.filter(x=>x.company_id===companyId&&x.active!==false&&(isAdmin()||x.id===currentUser?.structure_id));
    $("registerStructure").innerHTML=structures.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");
    $("registerCompany").disabled=!isAdmin();$("registerStructure").disabled=isModerator();
  }
  function renderBusinessRegisters(){
    if(!$("businessRegisterTable"))return;
    fillRegisterConfiguration();
    const registers=businessScopeRows(db.registers).filter(r=>isAdmin()||r.structure_id===currentUser?.structure_id);
    $("businessRegisterTable").innerHTML=registers.length?`<table><thead><tr><th>Entreprise</th><th>Structure</th><th>Registre</th><th>Mode</th><th>Équipement</th><th>Champs</th><th>Statut</th><th>Action</th></tr></thead><tbody>${registers.map(r=>`<tr><td>${esc(companyName(r.company_id))}</td><td>${esc(r.department)}</td><td><b>${esc(r.name)}</b><small>${esc(r.description||"")}</small></td><td><span class="badge">${r.record_mode==="A"?"Mode A":"Mode B"}</span></td><td>${r.requires_equipment?"Oui":"Non"}</td><td>${(r.fields||[]).length}</td><td>${r.active?"Actif":"Inactif"}</td><td><button class="secondary" data-edit-register="${esc(r.id)}">Modifier</button></td></tr>`).join("")}</tbody></table>`:'<div class="empty">Aucun registre métier configuré.</div>';
    $("businessRegisterTable").querySelectorAll("[data-edit-register]").forEach(b=>b.onclick=()=>editBusinessRegister(b.dataset.editRegister));
    const ops=businessScopeRows(db.entries.filter(x=>x.register_id));
    const visible=ops.filter(x=>isAdmin()||x.department===currentUser?.department);
    const rows=[];
    for(const op of visible){
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      if(op.record_mode==="A"){
        for(const event of events)rows.push({op,event,mode:"A"});
      }else rows.push({op,event:events.find(e=>e.event_type==="end")||null,mode:"B"});
    }
    $("businessOperationsTable").innerHTML=rows.length?`<table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Début</th><th>Fin</th><th>Déclarant</th><th>Statut opération</th><th>Statut événement</th><th>Signatures</th><th>Données métier</th><th>Action</th></tr></thead><tbody>${rows.map(({op,event,mode})=>{
      const endEvent=events.find(e=>e.event_type==="end");
      const start=eventsDate(op.operation_start_at),end=event?.event_type==="end"?event.event_at:(endEvent?.event_at||op.operation_end_at);
      const eventLabel=mode==="A"?(event?.event_type==="end"?"Fin":"Début"):"Opération complète";
      const action=event?.event_type==="end"?(event.workflow_stage!=="completed"?businessEventAction(event):"Vérifiée AQ"):(endEvent?"Fin déclarée – vérification en cours":'<button class="secondary" data-business-end="'+esc(op.id)+'">Déclarer la fin</button>');
      return `<tr><td>${esc(op.operation_code)}</td><td>${esc(op.type)}</td><td>${esc(op.department)}</td><td>Mode ${mode}</td><td>${eventLabel}</td><td>${esc(fmt(op.operation_start_at))}</td><td>${esc(end?fmt(end):"En attente")}</td><td>${esc(op.realizer_name||op.created_by_name)}</td><td>${esc(op.status)}</td><td>${esc(event?.status||"—")}</td><td>${businessEventSignaturesHtml(mode,events,event)}</td><td>${businessValuesHtml(op)}</td><td>${action}</td></tr>`;
    }).join("")}</tbody></table>`:'<div class="empty">Aucune déclaration métier pour le moment.</div>';
    $("businessOperationsTable").querySelectorAll("[data-business-end]").forEach(b=>b.onclick=()=>declareBusinessEnd(b.dataset.businessEnd));
    $("businessOperationsTable").querySelectorAll("[data-event-sign]").forEach(b=>b.onclick=()=>signBusinessEvent(b.dataset.eventSign,b.dataset.stage));
    const select=$("businessOperationRegister");
    if(select)select.innerHTML=registers.filter(r=>r.active&&(isAdmin()||r.structure_id===currentUser.structure_id)).map(r=>`<option value="${esc(r.id)}">${esc(r.department)} – ${esc(r.name)} (Mode ${r.record_mode})</option>`).join("");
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
      const display=f.type==="checkbox"?(value?"Oui":"Non"):(value===null||value===undefined||value===""?"—":String(value));
      return `<div><b>${esc(f.label)} :</b> ${esc(display)}</div>`;
    }).join("");
  }
  function eventsDate(value){return value?fmt(value):"—";}
  function businessEventAction(event){
    const stage=event.workflow_stage;
    let allowed=false,next="";
    if(stage==="realization"&&event.declared_by_id===currentUser?.id){allowed=true;next="realization";}
    else if(stage==="structure_verification"&&currentUser?.level==="verifier"&&currentUser.department===event.department){allowed=true;next="structure_verification";}
    else if(stage==="qa_verification"&&isQA()){allowed=true;next="qa_verification";}
    return allowed?`<button class="secondary" data-event-sign="${esc(event.id)}" data-stage="${next}">Signer : ${next==="realization"?"Réalisation":next==="structure_verification"?"Superviseur":"AQ"}</button>`:"En attente";
  }
  async function declareBusinessEnd(id){
    const op=db.entries.find(x=>x.id===id);if(!op)return;
    const entered=prompt("Date et heure réelles de fin (AAAA-MM-JJTHH:MM) :",toLocalInputValue(new Date()));
    if(entered===null)return;
    try{await apiFetch(`/api/operations/${encodeURIComponent(id)}/end-event`,{method:"POST",body:JSON.stringify({event_at:new Date(entered).toISOString(),description:"Déclaration différée de fin"})});await loadCloudData();refreshAll();toast("Fin déclarée. Elle suit maintenant son propre circuit de vérification.");}
    catch(error){toast(error.message);}
  }
  async function signBusinessEvent(id,stage){
    const password=prompt("Confirme ton identité en saisissant ton mot de passe :");if(password===null)return;
    const comment=prompt("Commentaire de signature (facultatif) :")||"";
    try{await apiFetch(`/api/operation-events/${encodeURIComponent(id)}/sign`,{method:"POST",body:JSON.stringify({stage,password,comment})});await loadCloudData();refreshAll();toast("Signature de l’événement enregistrée.");}
    catch(error){toast(error.message);}
  }
  async function createBusinessOperation(e){
    e.preventDefault();const register=db.registers.find(r=>r.id===$("businessOperationRegister").value);
    if(!register){toast("Sélectionne un registre actif.");return;}
    const values={};
    for(const field of register.fields||[]){
      const input=$("businessOperationFields").querySelector(`[data-field-key="${CSS.escape(field.key)}"]`);
      if(input)values[field.key]=field.type==="checkbox"?input.checked:input.value;
    }
    const start=$("businessOperationStart").value;
    try{
      await apiFetch("/api/register-operations",{method:"POST",body:JSON.stringify({register_id:register.id,equipment_id:$("businessOperationEquipment").value||null,event_at:new Date(start).toISOString(),description:$("businessOperationDescription").value,values})});
      await loadCloudData();$("businessOperationDialog").close();e.target.reset();refreshAll();toast("Déclaration métier créée dans le registre.");
    }catch(error){toast(error.message);}
  }
  function openBusinessOperationDialog(){
    const regs=businessScopeRows(db.registers).filter(r=>r.active&&(isAdmin()||r.structure_id===currentUser.structure_id));
    if(!regs.length){toast("Aucun registre métier actif dans ton périmètre.");return;}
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
  async function createInventoryItem(e){
    e.preventDefault();
    try{await apiFetch("/api/inventory/items",{method:"POST",body:JSON.stringify({company_id:$("inventoryCompany").value,code:$("inventoryCode").value,name:$("inventoryName").value,category:$("inventoryCategory").value,unit:$("inventoryUnit").value,lot_number:$("inventoryLot").value,expiry_date:$("inventoryExpiry").value||null,minimum_quantity:$("inventoryMinimum").value,location:$("inventoryLocation").value})});await loadCloudData();e.target.reset();refreshAll();toast("Article créé. Le stock initial est à zéro ; une réception doit être déclarée.");}
    catch(error){toast(error.message);}
  }
  async function createInventoryMovement(e){
    e.preventDefault();
    try{await apiFetch("/api/inventory/movements",{method:"POST",body:JSON.stringify({item_id:$("movementItem").value,movement_type:$("movementType").value,quantity:$("movementQuantity").value,adjustment_direction:$("movementAdjustmentDirection").value,source_structure_id:$("movementSource").value||null,destination_structure_id:$("movementDestination").value||null,reference:$("movementReference").value,reason:$("movementReason").value})});await loadCloudData();e.target.reset();refreshAll();toast("Mouvement déclaré. Il ne modifie le stock qu’après vérification finale AQ.");}
    catch(error){toast(error.message);}
  }
  function renderInventory(){
    if(!$("inventoryItemsTable"))return;
    const companies=isAdmin()?db.companies:db.companies.filter(x=>x.id===currentUser?.company_id);
    $("inventoryCompany").innerHTML=companies.map(x=>`<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("");$("inventoryCompany").disabled=!isAdmin();
    const structures=db.structures.filter(s=>s.company_id===$("inventoryCompany").value&&s.active!==false);
    const stockStructure=structures.find(s=>s.name==="Gestion de stock"),ownStructure=structures.find(s=>s.name===currentUser?.department);
    const structureOptions='<option value="">Sélectionner une structure</option>'+structures.map(s=>`<option value="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    $("movementSource").innerHTML=structureOptions;$("movementDestination").innerHTML=structureOptions;
    if(currentUser?.department==="Gestion de stock"){$("movementSource").value="";$("movementDestination").value=stockStructure?.id||"";}
    else{$("movementSource").value=stockStructure?.id||"";$("movementDestination").value=ownStructure?.id||"";}
    const canManageStockItems=isAdmin()||(currentUser?.department==="Gestion de stock"&&currentUser?.role!=="viewer");
    $("inventoryItemForm").classList.toggle("hidden",!canManageStockItems);
    $("inventoryMovementForm").classList.toggle("hidden",isQA()||currentUser?.role==="viewer");
    const movementType=$("movementType");
    if(!canManageStockItems){movementType.innerHTML='<option value="issue">Sortie / demande</option><option value="return">Retour vers le stock</option>';}
    else movementType.innerHTML='<option value="reception">Réception</option><option value="issue">Sortie / demande</option><option value="return">Retour</option><option value="adjustment">Ajustement</option>';
    const items=businessScopeRows(db.inventory_items);
    $("movementItem").innerHTML=items.map(x=>`<option value="${esc(x.id)}">${esc(x.code)} – ${esc(x.name)} (lot ${esc(x.lot_number||"—")})</option>`).join("");
    $("inventoryItemsTable").innerHTML=items.length?`<table><thead><tr><th>Code</th><th>Article</th><th>Lot</th><th>Unité</th><th>Stock disponible</th><th>Seuil minimum</th><th>Emplacement</th></tr></thead><tbody>${items.map(x=>`<tr><td>${esc(x.code)}</td><td>${esc(x.name)}</td><td>${esc(x.lot_number||"—")}</td><td>${esc(x.unit)}</td><td><b>${Number(x.quantity).toLocaleString("fr-FR")}</b></td><td>${Number(x.minimum_quantity).toLocaleString("fr-FR")}</td><td>${esc(x.location||"—")}</td></tr>`).join("")}</tbody></table>`:'<div class="empty">Aucun article en stock.</div>';
    const moves=businessScopeRows(db.inventory_movements);
    $("inventoryMovementsTable").innerHTML=moves.length?`<h4>Historique des mouvements</h4><table><thead><tr><th>Date</th><th>Article</th><th>Type</th><th>Quantité</th><th>Déclarant</th><th>Statut</th><th>Signatures</th><th>Action</th></tr></thead><tbody>${moves.map(m=>{const item=items.find(x=>x.id===m.item_id);const stage=m.status==="Brouillon"?"realization":m.status==="En attente de vérification stock"?"structure_verification":m.status==="En attente de vérification AQ"?"qa_verification":null;const can=(stage==="realization"&&m.declared_by_id===currentUser?.id)||(stage==="structure_verification"&&currentUser?.level==="verifier"&&currentUser.department==="Gestion de stock")||(stage==="qa_verification"&&isQA());const signatures=(db.inventory_movement_signatures||[]).filter(s=>s.movement_id===m.id).sort((a,b)=>new Date(a.signed_at)-new Date(b.signed_at)).map(s=>`${s.signature_stage==="realization"?"Réalisation":s.signature_stage==="structure_verification"?"Superviseur stock":"AQ"} : ${esc(s.signer_name)} · ${esc(fmt(s.signed_at))}`).join("<br>");return `<tr><td>${esc(fmt(m.declared_at))}</td><td>${esc(item?.code||m.item_id)}</td><td>${esc(m.movement_type)}</td><td>${Number(m.quantity).toLocaleString("fr-FR")} ${esc(m.unit)}</td><td>${esc(m.declared_by_name)}</td><td>${esc(m.status)}</td><td>${signatures||"—"}</td><td>${can?`<button class="secondary" data-stock-sign="${esc(m.id)}" data-stage="${stage}">Signer</button>`:"—"}</td></tr>`;}).join("")}</tbody></table>`:'<div class="empty">Aucun mouvement de stock.</div>';
    $("inventoryMovementsTable").querySelectorAll("[data-stock-sign]").forEach(b=>b.onclick=()=>signInventoryMovement(b.dataset.stockSign,b.dataset.stage));
  }
  async function signInventoryMovement(id,stage){
    const password=prompt("Confirme ton identité en saisissant ton mot de passe :");if(password===null)return;
    const comment=prompt("Commentaire (facultatif) :")||"";
    try{await apiFetch(`/api/inventory/movements/${encodeURIComponent(id)}/sign`,{method:"POST",body:JSON.stringify({stage,password,comment})});await loadCloudData();refreshAll();toast("Signature du mouvement enregistrée.");}
    catch(error){toast(error.message);}
  }
  function exportBusinessCsv(){
    const ops=businessScopeRows(db.entries.filter(x=>x.register_id));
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
    download(`registres_metier_${new Date().toISOString().slice(0,10)}.csv`,"\\ufeff"+data,"text/csv;charset=utf-8");
    audit("EXPORT_BUSINESS_REGISTERS","register_definitions","all",`Export des registres métier : ${rows.length} ligne(s), modes A/B`);
  }
  function exportBusinessPdf(){
    const ops=businessScopeRows(db.entries.filter(x=>x.register_id)),rows=[];
    for(const op of ops){const events=db.operation_events.filter(e=>e.operation_id===op.id);if(op.record_mode==="A")for(const ev of events)rows.push({code:op.operation_code,name:op.type,structure:op.department,mode:"A",event:ev.event_type,date:ev.event_at,status:ev.status,data:{...op.operation_data,...(ev.event_data||{})}});else{const end=events.find(e=>e.event_type==="end");rows.push({code:op.operation_code,name:op.type,structure:op.department,mode:"B",event:"Opération complète",date:op.operation_start_at,end:end?.event_at||"",status:`${op.status} / Fin : ${end?.status||"Non déclarée"}`,data:{...op.operation_data,start_event_data:events.find(e=>e.event_type==="start")?.event_data||{},end_event_data:end?.event_data||{},end_event_declared_by:end?.declared_by_name||"",end_event_declared_at:end?.declared_at||"",end_event_status:end?.status||"Non déclarée"}});}}
    const w=window.open("","_blank");if(!w){toast("Autorise les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registres métier</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#203040}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccd5dd;padding:5px;text-align:left;vertical-align:top}th{background:#eaf0f5}</style></head><body><h1>QUALEXA E-Logbook – Registres métier</h1><p>Exporté le ${esc(fmt(new Date()))} · ${rows.length} ligne(s)</p><table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Date début / événement</th><th>Fin</th><th>Statut</th><th>Données</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.structure)}</td><td>${r.mode}</td><td>${esc(r.event)}</td><td>${esc(fmt(r.date))}</td><td>${esc(r.end?fmt(r.end):"—")}</td><td>${esc(r.status)}</td><td>${esc(JSON.stringify(r.data))}</td></tr>`).join("")}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();audit("EXPORT_BUSINESS_REGISTERS_PDF","register_definitions","all",`PDF registres métier : ${rows.length} ligne(s)`);
  }

  function init(){
    // Mode cloud : les actions autorisées sont pilotées par les rôles et l’API.
    setInterval(()=>{if(currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}},60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}});
    $("loginForm").addEventListener("submit",login);$("consultingForm").addEventListener("submit",submitConsultingRequest);$all("[data-open-consulting]").forEach(b=>b.addEventListener("click",openConsultingModal));$all("[data-close-consulting]").forEach(b=>b.addEventListener("click",closeConsultingModal));$("consultingModal").addEventListener("click",e=>{if(e.target===$("consultingModal"))closeConsultingModal();});$("logoutBtn").onclick=logout;$all("[data-open-login]").forEach(b=>b.addEventListener("click",()=>showLogin()));$all("[data-back-landing]").forEach(b=>b.addEventListener("click",showLanding));initLandingPreferences();
    $all(".nav-btn").forEach(b=>b.onclick=()=>page(b.dataset.page));$all("[data-goto]").forEach(b=>b.onclick=()=>page(b.dataset.goto));$all("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
    $("addEquipmentBtn").onclick=()=>openEquipmentDialog();$("addEntryBtn").onclick=openEntryDialog;$("addUserBtn").onclick=()=>openUserDialog();
    $("equipmentForm").addEventListener("submit",saveEquipment);$("entryForm").addEventListener("submit",saveEntry);$("signatureForm").addEventListener("submit",submitSignature);$("cancelForm").addEventListener("submit",submitCancellation);$("userForm").addEventListener("submit",saveUser);$("reviewForm").addEventListener("submit",submitReview);$("lateEntryCheckbox").addEventListener("change",toggleLateEntryFields);
    $("equipmentSearch").addEventListener("input",renderEquipment);["equipmentCompanyFilter","equipmentDeptFilter","equipmentStatusFilter"].forEach(id=>$(id).addEventListener("change",renderEquipment));
    ["entryCompanyFilter","entryDeptFilter","entryStatusFilter","entryTypeFilter"].forEach(id=>$(id).addEventListener("change",renderEntries));
    $("addEntrySearchCriterion").addEventListener("click",addSearchCriterion);
    $("entryAdvancedSearch").addEventListener("input",renderEntries);
    $("entryAdvancedSearch").addEventListener("change",renderEntries);
    $("entryAdvancedSearch").addEventListener("click",e=>{const b=e.target.closest("[data-remove-criterion]");if(b){b.closest(".search-row").remove();refreshCriterionRemoveButtons();renderEntries();}});
    $("entryEquipment").addEventListener("change",()=>{syncEntryDepartment();refreshPreviousProductPreview();});$("entryType").addEventListener("change",()=>{syncCleaningType();refreshPreviousProductPreview();});$("entryPerformedAt").addEventListener("change",refreshPreviousProductPreview);$("entryPerformedAt").addEventListener("change",updateOperationEndFromDuration);$("entryDurationValue").addEventListener("input",updateOperationEndFromDuration);$("entryDurationUnit").addEventListener("change",updateOperationEndFromDuration);$("changePreviousProduct").addEventListener("change",togglePreviousProductOverride);$("userLevel").addEventListener("change",refreshRoleOptions);$("userDepartment").addEventListener("change",refreshRoleOptions);$("userCompany").addEventListener("change",()=>{const companyId=$("userCompany").value,items=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=items.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");refreshRoleOptions();});$("settingsCompany").addEventListener("change",refreshSettingsEditor);$("settingsDepartment").addEventListener("change",refreshSettingsEditor);$("addCompanyBtn").addEventListener("click",addCompany);
    $("refreshAudit").onclick=renderAudit;$("exportJsonBtn").onclick=exportJson;$("exportCsvBtn").onclick=exportCsv;
    $("archiveFileInput").addEventListener("change",importLocalFile);
    $("dangerAction").addEventListener("change",updateDangerControls);$("dangerEquipmentSelect").addEventListener("change",updateDangerControls);$("executeDangerAction").addEventListener("click",executeDangerAction);
    $("entryEquipment").addEventListener("change",syncMeasuredValueField);$("saveCleaningValidityBtn").addEventListener("click",saveCleaningValiditySetting);
    $("addRegisterField").addEventListener("click",()=>addRegisterFieldRow());
    $("registerCompany").addEventListener("change",fillRegisterConfiguration);
    $("businessRegisterForm").addEventListener("reset",()=>{setTimeout(()=>{$("registerEditingId").value="";$("registerActive").checked=true;$("businessRegisterForm").querySelector('button[type="submit"]').textContent="Créer le registre";$("registerFieldsEditor").innerHTML="";addRegisterFieldRow({label:"Nom du produit vrac",key:"produit_vrac",type:"text",required:true});addRegisterFieldRow({label:"Numéro de lot",key:"numero_lot",type:"text",required:true});},0);});
    $("businessRegisterForm").addEventListener("submit",createBusinessRegister);
    $("businessOperationForm").addEventListener("submit",createBusinessOperation);
    $("businessOperationRegister").addEventListener("change",renderBusinessOperationFields);
    $("newBusinessOperationBtn").addEventListener("click",openBusinessOperationDialog);
    $("inventoryItemForm").addEventListener("submit",createInventoryItem);
    $("inventoryMovementForm").addEventListener("submit",createInventoryMovement);$("movementType").addEventListener("change",()=>{
      const structures=db.structures.filter(s=>s.company_id===$("inventoryCompany").value&&s.active!==false),stock=structures.find(s=>s.name==="Gestion de stock"),own=structures.find(s=>s.name===currentUser?.department),other=structures.find(s=>s.name!=="Gestion de stock");
      if(currentUser?.department==="Gestion de stock"||isAdmin()){
        if($("movementType").value==="reception"){$("movementSource").value="";$("movementDestination").value=stock?.id||"";}
        else if($("movementType").value==="issue"){$("movementSource").value=stock?.id||"";$("movementDestination").value=other?.id||"";}
        else if($("movementType").value==="return"){$("movementSource").value=other?.id||"";$("movementDestination").value=stock?.id||"";}
        else{$("movementSource").value="";$("movementDestination").value="";}
      }else if($("movementType").value==="return"){$("movementSource").value=own?.id||"";$("movementDestination").value=stock?.id||"";}
      else if($("movementType").value==="issue"){$("movementSource").value=stock?.id||"";$("movementDestination").value=own?.id||"";}
    });
    $("inventoryCompany").addEventListener("change",renderInventory);
    $("exportBusinessCsvBtn").addEventListener("click",exportBusinessCsv);
    $("exportBusinessPdfBtn").addEventListener("click",exportBusinessPdf);
    addRegisterFieldRow({label:"Nom du produit vrac",key:"produit_vrac",type:"text",required:true});
    addRegisterFieldRow({label:"Numéro de lot",key:"numero_lot",type:"text",required:true});

    $("exportSelectedEquipmentCsv").onclick=exportSelectedEquipmentCsv;
    $("exportAllEquipmentCsvZip").onclick=exportAllEquipmentCsvZip;
    $("exportPdfBtn").onclick=exportPdfReport;$("entrySortMode").addEventListener("change",renderEntries);
    showLanding();
    restoreCloudSession();
  }
  async function login(e){
    e.preventDefault();
    const username=$("loginEmail").value.trim().toLowerCase(),password=$("loginPassword").value;
    const submit=$("loginForm").querySelector('[type="submit"]');if(submit)submit.disabled=true;
    try{
      await apiFetch("/api/login",{method:"POST",body:JSON.stringify({username,password})});
      currentUser=await apiFetch("/api/me");
      await loadCloudData();
      showApp();setUserHeader();refreshAll();page("dashboard");
      $("loginPassword").value="";
    }catch(error){
      currentUser=null;
      $("loginMessage").textContent=error.status===401?"Identifiant ou mot de passe incorrect, ou compte désactivé.":error.message;
    }finally{if(submit)submit.disabled=false;}
  }
  async function logout(){
    try{await apiFetch("/api/logout",{method:"POST",body:"{}"});}
    catch(error){console.warn("Fermeture de session côté serveur :",error.message);}
    currentUser=null;db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},settings:{cleaning_validity_days:7,company_structure:{}},companies:[]};
    showLogin("Session fermée.");$("loginPassword").value="";
  }
  function setUserHeader(){ $("userName").textContent=currentUser.full_name;$("userRole").textContent=roleLabel(currentUser);$("userInitials").textContent=currentUser.full_name.slice(0,1).toUpperCase();$("connectionLabel").textContent="QUALEXA · E-Logbook";$("stockNavBtn").classList.toggle("hidden",!canAccessStock());$all(".admin-only").forEach(b=>b.classList.toggle("hidden",!isAdmin()));$all(".moderator-or-admin").forEach(b=>b.classList.toggle("hidden",!canManageUsers()));$all(".export-access").forEach(b=>b.classList.toggle("hidden",!(isAdmin()||currentUser?.level==="verifier"||isQA())));$("addEquipmentBtn").classList.toggle("hidden",!(isAdmin()||currentUser?.level==="verifier"||isModerator()));$("addEntryBtn").classList.toggle("hidden",currentUser.role==="viewer"||(isQA()&&!db.equipment.some(x=>x.equipment_type==="measurement"))); }
  function refreshAll(){ synchronizeExpiredCleaningStatuses();renderDashboard();renderEquipment();renderEntries();renderAudit();renderUsers();fillOptions();fillExportEquipmentOptions();renderBusinessRegisters();renderInventory(); }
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
    const eq=globalAQ?db.equipment.filter(e=>sameCompany(e)):currentUser?.role==="admin"?[]:db.equipment.filter(e=>canSeeEquipment(e));
    const en=globalAQ?db.entries.filter(e=>sameCompany(e)):currentUser?.role==="admin"?[]:db.entries.filter(e=>canSeeEntry(e));
    const scopeText=globalAQ?`Vision globale – ${companyName(currentUser.company_id)} – toutes les structures`:currentUser?.role==="admin"?"Compte administrateur – gestion globale des entreprises, comptes et paramètres ; aucune vue opérationnelle globale":`Vue limitée à ${companyName(currentUser.company_id)} – ${currentUser?.department||"—"}`;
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
    $("structureQueuePanel").classList.toggle("hidden",!(isQA()||currentUser?.level==="verifier"));$("qaQueuePanel").classList.toggle("hidden",!isQA());
    const statusEquipment=eq.filter(x=>["Sale","En maintenance"].includes(x.status));$("equipmentStatusList").innerHTML=table(["Équipement","Structure","Statut","Fin validité nettoyage"],statusEquipment.map(x=>[esc(x.code+" – "+x.name),esc(x.department),badge(x.status),esc(x.clean_valid_until?fmt(x.clean_valid_until):"—")]));
    $("recentEntries").innerHTML=table(["Identification de l’opération","Date","Nom de l’équipement","Codification","Type","Produit","Lot","Réalisateur","Statut"],en.slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,8).map(e=>[esc(e.operation_code||"—"),datePart(e.operation_start_at||e.performed_at)+" "+timePart(e.operation_start_at||e.performed_at),esc(e.equipment_name||"—"),esc(e.equipment_code||"—"),esc(e.type),esc(e.product||"—"),esc(e.batch||"—"),esc(e.realizer_name||"—"),badge(e.status)]));
  }
  function fillOptions(){
    const eq=visibleEquipment().filter(e=>!isQA()||e.equipment_type==="measurement");$("entryType").innerHTML=TYPES.map(t=>`<option>${esc(t)}</option>`).join("");$("entryTypeFilter").innerHTML='<option value="">Tous les types</option>'+TYPES.map(t=>`<option>${esc(t)}</option>`).join("");
    $("entryEquipment").innerHTML=eq.map(e=>`<option value="${e.id}">${esc(e.code)} – ${esc(e.name)} (${esc(e.department)})</option>`).join("");
    const companyOptions=(isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id));["equipmentCompanyFilter","entryCompanyFilter"].forEach(id=>{$(id).innerHTML='<option value="">Toutes les entreprises autorisées</option>'+companyOptions.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");});const depts=isAdmin()||isQA()?DEPARTMENTS:[currentUser.department];["equipmentDeptFilter","entryDeptFilter"].forEach(id=>{$(id).innerHTML='<option value="">Toutes les structures autorisées</option>'+depts.map(d=>`<option>${esc(d)}</option>`).join("");});
    $("equipmentForm").elements.department.innerHTML=(isAdmin()?DEPARTMENTS:[currentUser.department]).map(d=>`<option>${esc(d)}</option>`).join("");$("equipmentForm").elements.company_id.innerHTML=(isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id)).map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");if(isModerator())$("equipmentForm").elements.company_id.disabled=true;else $("equipmentForm").elements.company_id.disabled=false;
    $("userDepartment").innerHTML=USER_DEPARTMENTS.map(d=>`<option>${esc(d)}</option>`).join("");$("userCompany").innerHTML=db.companies.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");refreshRoleOptions();syncEntryDepartment();
  }
  function canManageEquipment(e){return isAdmin()||(sameCompany(e)&&(currentUser?.level==="verifier"||isModerator())&&currentUser.department===e.department);}
  function renderEquipment(){const q=$("equipmentSearch").value.toLowerCase(),co=$("equipmentCompanyFilter").value,dep=$("equipmentDeptFilter").value,st=$("equipmentStatusFilter").value;const data=visibleEquipment().filter(e=>[e.code,e.name,e.department,e.location,companyName(e.company_id)].join(" ").toLowerCase().includes(q)&&(!co||e.company_id===co)&&(!dep||e.department===dep)&&(!st||e.status===st));$("equipmentTable").innerHTML=table(["Codification","Nom de l’équipement","Entreprise","Type","Structure","Localisation","Statut","Actions"],data.map(e=>[ `<b>${esc(e.code)}</b>`,esc(e.name),esc(companyName(e.company_id)),e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process",esc(e.department),esc(e.location||"—"),badge(e.status),`${canManageEquipment(e)?`<button class="action-btn" data-editeq="${e.id}">Modifier</button>`:""}<button class="action-btn" data-eqhist="${e.id}">Historique</button>`]));$all("[data-editeq]").forEach(b=>b.onclick=()=>openEquipmentDialog(b.dataset.editeq));$all("[data-eqhist]").forEach(b=>b.onclick=()=>{const eq=db.equipment.find(e=>e.id===b.dataset.eqhist);const row=$("entryAdvancedSearch").querySelector(".search-row");if(row){row.querySelector(".entry-criterion").value="equipment";row.querySelector(".entry-criterion-value").value=eq?.code||"";}page("entries");renderEntries();});}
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
    const data=visibleEntries().filter(e=>searchCriteriaMatch(e)&&(!co||e.company_id===co)&&(!dep||e.department===dep)&&(!st||e.status===st)&&(!typ||e.type===typ)).sort((a,b)=>new Date(sortDate(b))-new Date(sortDate(a)));
    const records=data.map(e=>{
      const actions=[];
      if(!e.realization_signed_at&&e.status!=="Annulé"&&e.created_by_id===currentUser.id)actions.push(`<button class="action-btn" data-realize="${e.id}">Signer réalisation</button>`);
      if(canVerifyStructure(e))actions.push(`<button class="action-btn primary" data-verify="${e.id}">Vérifier</button>`);
      if(e.verified_at&&!e.verified_by_qa_at&&e.status!=="Annulé"&&isQA()&&e.verified_by_id!==currentUser.id)actions.push(`<button class="action-btn" data-verifyqa="${e.id}">Vérification AQ</button>`);
      if(((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ")||(currentUser.level==="verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"))&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-reject="${e.id}">Refuser / retourner</button>`);
      if(e.status==="Retourné pour correction"&&(e.created_by_id===currentUser.id||currentUser.level==="verifier"&&canSeeDepartment(e.department,e.company_id)))actions.push(`<button class="action-btn" data-correct="${e.id}">Corriger</button>`);
      if(isQA()&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-cancel="${e.id}">Annuler</button>`);
      if(e.attachment)actions.push(`<button class="action-btn" data-attachment="${e.id}">Pièce jointe</button>`);
      actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);
      return {id:e.id,operation_code:e.operation_code||"—",company:companyName(e.company_id),declaration_date:datePart(e.declaration_at||e.system_entered_at),declaration_time:timePart(e.declaration_at||e.system_entered_at),start_date:datePart(e.operation_start_at||e.performed_at),start_time:timePart(e.operation_start_at||e.performed_at),end_date:datePart(e.operation_end_at),end_time:timePart(e.operation_end_at),equipment_name:e.equipment_name||"—",equipment_code:e.equipment_code||"—",department:e.department||"—",type:e.type||"—",cleaning_subtype:e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—",previous_product:e.previous_product||"—",previous_batch:e.previous_batch||"—",product:e.product||"—",batch:e.batch||"—",realizer_name:e.realizer_name||"—",status:e.status||"—",cancellation_reason:e.cancellation_reason||"—",actions:actions.join(" ")};
    });
    const columns=[
      {key:"operation_code",label:"Identification opération"},{key:"company",label:"Entreprise"},
      {key:"declaration_date",label:"Date déclaration"},{key:"declaration_time",label:"Heure déclaration"},
      {key:"start_date",label:"Date début"},{key:"start_time",label:"Heure début"},
      {key:"end_date",label:"Date fin"},{key:"end_time",label:"Heure fin"},
      {key:"equipment_name",label:"Nom de l’équipement"},{key:"equipment_code",label:"Codification équipement"},
      {key:"department",label:"Structure"},{key:"type",label:"Type de registre"},{key:"cleaning_subtype",label:"Nature du nettoyage"},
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
    $all("[data-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.detail));
    $all("[data-attachment]").forEach(b=>b.onclick=()=>downloadAttachment(b.dataset.attachment));
  }
  function renderAudit(){
    const rows=db.audit_events.filter(a=>{
      if(isAdmin())return true;
      const entry=db.entries.find(e=>e.id===a.record_id);
      const equipment=db.equipment.find(e=>e.id===a.record_id);
      const linkedCompany=entry?.company_id||equipment?.company_id||a.company_id;
      const linkedDepartment=entry?.department||equipment?.department||a.department;
      if(!currentUser?.company_id||linkedCompany!==currentUser.company_id)return false;
      if(linkedDepartment&&!canSeeDepartment(linkedDepartment,linkedCompany))return false;
      if(entry)return canSeeEntry(entry);
      if(equipment)return canSeeEquipment(equipment);
      // Les anciens événements sont rattachés à l'entreprise par leur enregistrement métier quand celui-ci existe.
      return !!linkedCompany;
    });
    $("auditTable").innerHTML=table(["Date / heure","Utilisateur","Action","Objet","Identifiant opération / enregistrement","Ancienne valeur","Nouvelle valeur","Justification","Détails"],rows.map(a=>[fmt(a.timestamp||a.occurred_at),esc(a.actor_name),esc(a.action_type||a.action),esc(a.table_name),esc(a.operation_id||a.record_id||"—"),esc(a.old_value?JSON.stringify(a.old_value):"—"),esc(a.new_value?JSON.stringify(a.new_value):"—"),esc(a.reason||"—"),esc(a.summary||"")]));
  }
  function renderUsers(){if(!canManageUsers())return;updateDangerControls();const scoped=isAdmin()?db.users:db.users.filter(u=>u.company_id===currentUser.company_id&&u.department===currentUser.department&&u.role!=="admin");$("usersTable").innerHTML=table(["Nom","Identifiant","Entreprise","Structure","Rôle","Statut","Actions"],scoped.map(u=>[esc(u.full_name),esc(u.username),esc(companyName(u.company_id)),esc(u.department||"—"),esc(roleLabel(u)),u.active===false?badge("Verrouillé"):badge("Actif"),u.role==="admin"?"Compte protégé":`<button class="action-btn" data-edituser="${u.id}">Modifier</button>${isAdmin()?`<button class="action-btn ${u.active===false?"":"danger-btn"}" data-toggleuser="${u.id}">${u.active===false?"Déverrouiller":"Verrouiller"}</button><button class="action-btn danger-btn" data-deleteuser="${u.id}">Désactiver</button>`:""}`]));$all("[data-edituser]").forEach(b=>b.onclick=()=>openUserDialog(b.dataset.edituser));$all("[data-toggleuser]").forEach(b=>b.onclick=()=>toggleUserLock(b.dataset.toggleuser));$all("[data-deleteuser]").forEach(b=>b.onclick=()=>deleteUser(b.dataset.deleteuser));if(isAdmin()){$("companiesTable").innerHTML=table(["Entreprise","Identifiant","Structures"],db.companies.map(c=>[esc(c.name),esc(c.id),esc(DEPARTMENTS.join(", "))]));}else if($("companiesTable"))$("companiesTable").innerHTML="";refreshSettingsEditor();}
  async function toggleUserLock(id){if(!isAdmin())return;const u=db.users.find(x=>x.id===id);if(!u||u.role==="admin")return;const next=u.active===false;if(!confirm(`${next?"Déverrouiller":"Verrouiller"} le compte ${u.username} ?`))return;try{await apiFetch(`/api/users/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify({active:next})});await loadCloudData();refreshAll();toast(next?"Compte déverrouillé.":"Compte verrouillé.");}catch(error){toast(error.message||"Modification du compte impossible.");}}
async function deleteUser(id){if(!isAdmin()){toast("Seul l’administrateur peut désactiver un compte.");return;}const u=db.users.find(x=>x.id===id);if(!u||u.role==="admin")return;if(!confirm(`Désactiver le compte ${u.username} ? Les opérations et signatures historiques seront conservées.`))return;try{await apiFetch(`/api/users/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify({active:false})});await loadCloudData();refreshAll();toast("Compte désactivé. Les historiques sont conservés.");}catch(error){toast(error.message||"Désactivation impossible.");}}
  async function addCompany(){if(!isAdmin())return;const name=$("newCompanyName").value.trim();if(!name){toast("Saisir le nom de l’entreprise.");return;}if(db.companies.some(c=>c.name.toLowerCase()===name.toLowerCase())){toast("Cette entreprise existe déjà.");return;}try{await apiFetch("/api/companies",{method:"POST",body:JSON.stringify({name})});await loadCloudData();$("newCompanyName").value="";fillOptions();renderUsers();toast("Entreprise et structures par défaut enregistrées dans le Cloud.");}catch(error){toast(error.message||"Création de l’entreprise impossible.");}}
  function refreshSettingsEditor(){if(!$("settingsCompany"))return;const previousCompany=$("settingsCompany").value,previousDepartment=$("settingsDepartment").value;const choices=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);$("settingsCompany").innerHTML=choices.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");if(choices.some(c=>c.id===previousCompany))$("settingsCompany").value=previousCompany;if(isModerator())$("settingsCompany").disabled=true;else $("settingsCompany").disabled=false;const deps=isAdmin()?DEPARTMENTS:[currentUser.department];$("settingsDepartment").innerHTML=deps.map(d=>`<option>${esc(d)}</option>`).join("");if(deps.includes(previousDepartment))$("settingsDepartment").value=previousDepartment;$("settingsDepartment").disabled=isModerator();const key=`${$("settingsCompany").value}::${$("settingsDepartment").value}`;$("cleaningValidityDays").value=db.settings.company_structure?.[key]?.cleaning_validity_days||7;}
  function openEquipmentDialog(id=null){const existing=id?db.equipment.find(x=>x.id===id):null;if(existing&&!canManageEquipment(existing)){toast("Modification réservée au vérificateur de la structure ou à l’administrateur.");return;}if(!existing&&!(isAdmin()||currentUser?.level==="verifier"||isModerator())){toast("Ajout réservé au vérificateur de structure ou à l’administrateur.");return;}const form=$("equipmentForm");form.reset();fillOptions();$("equipmentDialogTitle").textContent=existing?"Modifier un équipement":"Nouvel équipement";form.elements.id?.remove();if(existing){const hidden=document.createElement("input");hidden.type="hidden";hidden.name="id";hidden.value=existing.id;form.appendChild(hidden);for(const k of ["code","name","department","company_id","equipment_type","location","manufacturer","serial","status"])if(form.elements[k])form.elements[k].value=existing[k]||""; }else {if(currentUser?.level==="verifier"||isModerator())form.elements.department.value=currentUser.department;form.elements.company_id.value=currentUser.company_id||db.companies[0].id;}const companyField=$("equipmentCompanyField");if(isAdmin()){companyField.classList.remove("hidden");form.querySelector('input[type="hidden"][name="company_id"]')?.remove();form.elements.company_id.disabled=false;}else{companyField.classList.add("hidden");form.elements.company_id.disabled=true;let hiddenCompany=form.querySelector('input[type="hidden"][name="company_id"]');if(!hiddenCompany){hiddenCompany=document.createElement("input");hiddenCompany.type="hidden";hiddenCompany.name="company_id";form.appendChild(hiddenCompany);}hiddenCompany.value=existing?.company_id||currentUser.company_id;}$("equipmentDialog").showModal();}
  async function saveEquipment(e){
 e.preventDefault();
 const d=Object.fromEntries(new FormData(e.target).entries()),id=d.id||null,existing=id?db.equipment.find(x=>x.id===id):null;
 d.company_id=existing?.company_id||(isModerator()?currentUser.company_id:(d.company_id||currentUser.company_id||db.companies[0]?.id));
 if(existing&&!canManageEquipment(existing)){toast("Droit de modification insuffisant.");return;}
 if(!existing&&!(isAdmin()||currentUser?.level==="verifier"||isModerator())){toast("Droit d’ajout insuffisant.");return;}
 if((currentUser?.level==="verifier"||isModerator())&&d.department!==currentUser.department){toast("Un vérificateur ne peut gérer que les équipements de sa propre structure.");return;}
 if(db.equipment.some(x=>x.id!==id&&x.company_id===d.company_id&&x.code.toLowerCase()===String(d.code||"").toLowerCase())){toast("Ce code équipement existe déjà.");return;}
 try{
  const payload={...d};delete payload.id;
   const structure=db.structures.find(s=>s.company_id===payload.company_id&&s.name===payload.department&&s.active!==false);
   payload.structure_id=existing?.structure_id||structure?.id||(isModerator()?currentUser.structure_id:null);
   if(!payload.structure_id){toast("Structure introuvable pour cette entreprise. Vérifie le référentiel des structures.");return;}
   if(existing)await apiFetch(`/api/equipment/${encodeURIComponent(id)}`,{method:"PUT",body:JSON.stringify(payload)});
   else await apiFetch("/api/equipment",{method:"POST",body:JSON.stringify(payload)});
  await loadCloudData();$("equipmentDialog").close();e.target.reset();refreshAll();
  toast(existing?"Équipement modifié dans le Cloud.":"Équipement enregistré dans le Cloud.");
 }catch(error){toast(error.message||"L’équipement n’a pas pu être enregistré.");}
}
  function toggleLateEntryFields(){const on=$("lateEntryCheckbox")?.checked;$("lateJustificationField")?.classList.toggle("hidden",!on);const reason=$("entryForm")?.elements.late_justification;if(reason)reason.required=!!on;}
  function syncCleaningType(){const show=$("entryType")?.value==="Nettoyage équipement",field=$("cleaningSubtypeField");field?.classList.toggle("hidden",!show);const radios=$$("#entryForm input[name=cleaning_subtype]");radios.forEach((r,i)=>{r.required=show&&i===0;if(!show)r.checked=false;});}
  function toLocalInputValue(date){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  function updateOperationEndFromDuration(){const startValue=$("entryPerformedAt").value,n=Number($("entryDurationValue")?.value||0),unit=$("entryDurationUnit")?.value||"minutes",duration=n>0?n*(unit==="hours"?60:1):0,endInput=$("entryOperationEndAt");$("entryDuration").value=duration||"";if(!endInput)return;if(duration>0&&startValue){const start=new Date(startValue);if(!Number.isNaN(+start)){start.setMinutes(start.getMinutes()+duration);endInput.value=toLocalInputValue(start);endInput.readOnly=true;return;}}endInput.readOnly=false;}
  function effectiveOperationDate(e){const actual=e.operation_start_at||e.performed_at;const value=e.late_entry?(e.operation_end_at||actual||e.declaration_at||e.system_entered_at):(e.operation_end_at||e.declaration_at||actual||e.system_entered_at);return new Date(value);}
  function previousProductFor(equipmentId,referenceDate,excludeId=null){const ref=new Date(referenceDate);return db.entries.filter(x=>x.equipment_id===equipmentId&&x.id!==excludeId&&x.type!=="Nettoyage équipement"&&x.status!=="Annulé"&&(x.product||x.batch)&&effectiveOperationDate(x)<ref).sort((a,b)=>effectiveOperationDate(b)-effectiveOperationDate(a))[0]||null;}
  function refreshPreviousProductPreview(){const eqId=$("entryEquipment")?.value,when=$("entryPerformedAt")?.value,prev=eqId&&when?previousProductFor(eqId,new Date(when)):null;const field=$("previousProductField");if(!field)return;field.classList.toggle("hidden",$("entryType").value!=="Nettoyage équipement");$("previousProductPreview").textContent=prev?`${prev.product||"Produit non renseigné"} – Lot : ${prev.batch||"Non renseigné"}`:"Aucune opération précédente avec produit/lot identifié.";field.dataset.previousId=prev?.id||"";}
  function togglePreviousProductOverride(){const on=$("changePreviousProduct").checked;$("previousProductOverrideFields").classList.toggle("hidden",!on);$("previousProductOverrideReason").required=on;$("previousProductOverrideName").required=on;}
  function openEntryDialog(){const allowed=visibleEquipment().filter(e=>!isQA()||e.equipment_type==="measurement");if(!allowed.length){toast("Aucun équipement n'est encore référencé dans votre structure.");return;}$("entryForm").reset();const nowLocal=toLocalInputValue(new Date());$("entryForm").elements.performed_at.value=nowLocal;$("entryForm").elements.operation_end_at.value="";$("entryOperationEndAt").readOnly=false;$("entryDurationValue").value="";$("entryDurationUnit").value="minutes";$("entryDuration").value="";$("changePreviousProduct").checked=false;$("previousProductOverrideFields").classList.add("hidden");togglePreviousProductOverride();fillOptions();syncEntryDepartment();syncMeasuredValueField();syncCleaningType();toggleLateEntryFields();refreshPreviousProductPreview();$("entryDialog").showModal();}
  function syncEntryDepartment(){const id=$("entryEquipment").value,eq=db.equipment.find(x=>x.id===id);if($("entryDepartment"))$("entryDepartment").value=eq?.department||currentUser?.department||"";syncMeasuredValueField();}
  function syncMeasuredValueField(){const eq=db.equipment.find(x=>x.id===$("entryEquipment").value);const field=$("measuredValueField");if(field)field.classList.toggle("hidden",eq?.equipment_type!=="measurement");}
  async function saveEntry(e){e.preventDefault();const form=e.target,d=Object.fromEntries(new FormData(form).entries()),eq=db.equipment.find(x=>x.id===d.equipment_id);if(!eq||!canSeeEquipment(eq)){toast("Équipement hors de votre périmètre d'habilitation.");return;}
    const start=new Date(d.performed_at);let end=d.operation_end_at?new Date(d.operation_end_at):null;const durationMinutes=Number(d.operation_duration_minutes||0);if(durationMinutes>0){end=new Date(start.getTime()+durationMinutes*60000);d.operation_end_at=toLocalInputValue(end);}else if(!d.operation_end_at){end=null;}
    if(!d.performed_at||Number.isNaN(+start)||start>new Date()){toast("La date et l’heure de début doivent être renseignées et ne peuvent pas être dans le futur.");return;}if(end&& (Number.isNaN(+end)||end<start||end>new Date())){toast("La date/heure de fin doit être postérieure ou égale au début et ne peut pas être dans le futur. Vérifiez la durée sélectionnée.");return;}
    if(d.type==="Nettoyage équipement"&&!d.cleaning_subtype){toast("La nature du nettoyage doit être sélectionnée : mineur (partiel) ou majeur (complet).");return;}
    const late=!!form.elements.late_entry.checked;if(late&&!String(d.late_justification||"").trim()){toast("La justification de l’enregistrement tardif est obligatoire.");return;}if(!late)d.late_justification="";
    const measuredText=String(d.measured_value||"").trim().replace(",",".");const numericWithOptionalUnit=measuredText.match(/^([-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?)(?:\s*[^\d].*)?$/i);if(numericWithOptionalUnit&&Number(numericWithOptionalUnit[1])<0){toast("La valeur mesurée numérique ne peut pas être inférieure à 0.");return;}
    if(eq.equipment_type!=="measurement")delete d.measured_value;if(isQA()&&eq.equipment_type!=="measurement"){toast("L’Assurance qualité peut réaliser uniquement des opérations sur les équipements de mesure.");return;}
    if(["Hors service","En maintenance","En attente de qualification"].includes(eq.status)&&d.type.toLowerCase().includes("utilisation")){toast("Utilisation bloquée : statut équipement incompatible.");return;}
    delete d.attachment_file;delete d.actual_performed_at;const file=$("attachmentFile").files[0];let attachment=null;if(file){if(file.size>MAX_FILE){toast("Fichier trop volumineux : taille maximale 1 Mo.");return;}attachment={name:file.name,type:file.type||"application/octet-stream",size:file.size,data:await readFile(file)};}
    const enteredAt=new Date(),startISO=start.toISOString(),endISO=end?end.toISOString():null,qaMeasurement=isQA()&&eq.equipment_type==="measurement";const item={id:localId(),operation_code:nextOperationCode(enteredAt,eq.company_id||currentUser.company_id||db.companies[0].id),...d,realizer_name:currentUser.full_name,department:eq.department,equipment_code:eq.code,equipment_name:eq.name,equipment_type:eq.equipment_type||"process",performed_at:startISO,operation_start_at:startISO,operation_end_at:endISO,declaration_at:new Date(d.declaration_at||enteredAt).toISOString(),actual_performed_at:startISO,late_entry:late,late_justification:d.late_justification||"",system_entered_at:enteredAt.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,created_by_id:currentUser.id,created_by_name:currentUser.full_name,created_at:enteredAt.toISOString(),cleaning_subtype:d.cleaning_subtype||"",company_id:eq.company_id||currentUser.company_id||db.companies[0].id,status:qaMeasurement?"Réalisation signée – vérification non requise":"Brouillon",workflow_stage:qaMeasurement?"completed":"realization",verification_exempt:qaMeasurement,equipment_status_before:eq.status,attachment};
    if(qaMeasurement){item.realization_signed_at=enteredAt.toISOString();item.realization_signed_by_id=currentUser.id;item.realization_signed_by=currentUser.full_name;item.realization_comment="Opération réalisée par l’Assurance qualité sur un équipement de mesure – vérification non requise selon la règle V7.8.";}
    if(d.type==="Nettoyage équipement") {const previous=previousProductFor(eq.id,startISO);item.previous_product=previous?.product||"";item.previous_batch=previous?.batch||"";item.previous_operation_id=previous?.id||null;if($("changePreviousProduct").checked){const reason=$("previousProductOverrideReason").value.trim();if(!reason||!$("previousProductOverrideName").value.trim()){toast("Le nom du produit précédent et la justification du changement sont obligatoires.");return;}item.previous_product=$("previousProductOverrideName").value.trim();item.previous_batch=$("previousProductOverrideBatch").value.trim();item.previous_product_override=true;item.previous_product_override_reason=reason;item.previous_product_override_by=currentUser.full_name;item.previous_product_override_at=enteredAt.toISOString();}}try{
      const payload={...item};delete payload.id;delete payload.operation_code;delete payload.attachment;
      await apiFetch("/api/operations",{method:"POST",body:JSON.stringify(payload)});
      await loadCloudData();$("entryDialog").close();form.reset();refreshAll();
      toast(attachment?"Opération enregistrée dans le Cloud. La pièce jointe n’a pas été transférée.":"Opération enregistrée dans le Cloud.");
      return;
    }catch(error){toast(error.message||"L’opération n’a pas pu être enregistrée.");return;}
    db.entries.unshift(item);const isMajorCleaning=d.type==="Nettoyage équipement"&&d.cleaning_subtype==="major"&&!qaMeasurement;if(d.final_status&&d.final_status!=="Sans objet"&&!isMajorCleaning)eq.status=d.final_status;if(isMajorCleaning){const days=cleaningDays(item.company_id,item.department);const valid=new Date(endISO||startISO);valid.setDate(valid.getDate()+days);valid.setHours(23,59,59,999);item.clean_last_major_at=endISO;item.clean_valid_until=valid.toISOString();item.cleaning_validity_days=days;}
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
 e.preventDefault();if(!activeEntry)return;
 const password=String(e.target.elements.password.value||"");
 const comment=String(e.target.elements.comment.value||"").trim();
 if(!password){toast("Le mot de passe est obligatoire pour confirmer la signature.");return;}
 const stage=signatureAction==="realize"?"realization":signatureAction==="verify"?"structure_verification":"qa_verification";
 try{
  await apiFetch(`/api/operations/${encodeURIComponent(activeEntry.id)}/sign`,{method:"POST",body:JSON.stringify({stage,comment,password})});
  await loadCloudData();$("signatureDialog").close();refreshAll();
  toast(signatureAction==="verifyqa"?"Opération vérifiée par l’Assurance qualité.":signatureAction==="verify"?"Vérification de la structure effectuée. En attente de l’AQ.":"Réalisation signée, en attente de vérification.");
 }catch(error){toast(error.message||"La signature n’a pas pu être enregistrée.");}
}
  function openCancelDialog(id){
    if(!isQA()){toast("Seule l'Assurance qualité peut annuler une opération.");return;}
    activeEntry=db.entries.find(e=>e.id===id);if(!activeEntry||activeEntry.status==="Annulé")return;
    $("cancelEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;
    $("cancelForm").reset();$("cancelDialog").showModal();
  }
  async function submitCancellation(e){
 e.preventDefault();if(!isQA()||!activeEntry)return;
 const reason=String(e.target.elements.reason.value||"").trim();
 const detail=String(e.target.elements.detail.value||"").trim();
 if(!reason){toast("Sélectionnez un motif d’annulation.");return;}
 try{
  await apiFetch(`/api/operations/${encodeURIComponent(activeEntry.id)}/cancel`,{method:"POST",body:JSON.stringify({reason,detail})});
  await loadCloudData();$("cancelDialog").close();refreshAll();
  toast("Opération annulée. Elle reste conservée dans le registre et l’audit trail.");
 }catch(error){toast(error.message||"L’annulation n’a pas pu être enregistrée.");}
}
  let reviewAction="reject";
  function openReviewDialog(id,action){activeEntry=db.entries.find(x=>x.id===id);if(!activeEntry)return;reviewAction=action;$("reviewDialogTitle").textContent=action==="reject"?"Refus et retour pour correction":"Correction de l’opération";$("reviewReasonLabel").classList.toggle("hidden",action==="correct");$("reviewDescriptionLabel").classList.toggle("hidden",action!=="correct");$("reviewForm").elements.reason.required=action==="reject";$("reviewForm").elements.corrected_description.required=action==="correct";$("reviewForm").elements.corrected_performed_at.required=action==="correct";$("reviewForm").reset();if(action==="correct"){for(const key of ["corrected_description","corrected_product","corrected_batch","corrected_measured_value","corrected_observation","corrected_attachment_ref","corrected_performed_at"]){if($("reviewForm").elements[key])$("reviewForm").elements[key].value=key==="corrected_performed_at"?new Date(activeEntry.performed_at).toISOString().slice(0,16):(activeEntry[key.replace("corrected_","")]||"");}}$("reviewEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;$("reviewDialog").showModal();}
  async function submitReview(e){
 e.preventDefault();if(!activeEntry)return;
 const reason=String(e.target.elements.reason.value||"").trim();
 if(reviewAction==="reject"){
  if(!reason){toast("Le motif du refus est obligatoire.");return;}
  try{
   await apiFetch(`/api/operations/${encodeURIComponent(activeEntry.id)}/reject`,{method:"POST",body:JSON.stringify({reason})});
   await loadCloudData();$("reviewDialog").close();refreshAll();toast("Opération retournée pour correction.");
  }catch(error){toast(error.message||"Le retour pour correction a échoué.");}
  return;
 }
 const description=String(e.target.elements.corrected_description.value||"").trim();
 const performed=e.target.elements.corrected_performed_at.value;
 if(!description||!performed){toast("La description et la date/heure corrigées sont obligatoires.");return;}
 if(new Date(performed)>new Date()){toast("La date de réalisation corrigée ne peut pas être dans le futur.");return;}
 const payload={
  reason:reason||activeEntry.rejection_reason||"Correction demandée",description,
  product:e.target.elements.corrected_product.value.trim(),
  batch:e.target.elements.corrected_batch.value.trim(),
  measured_value:e.target.elements.corrected_measured_value.value.trim(),
  observation:e.target.elements.corrected_observation.value.trim(),
  operation_start_at:new Date(performed).toISOString(),
  operation_end_at:activeEntry.operation_end_at||null
 };
 try{
  await apiFetch(`/api/operations/${encodeURIComponent(activeEntry.id)}/correct`,{method:"POST",body:JSON.stringify(payload)});
  await loadCloudData();$("reviewDialog").close();refreshAll();
  toast("Correction enregistrée avec historique. Le circuit de signature recommence.");
 }catch(error){toast(error.message||"La correction n’a pas pu être enregistrée.");}
}
  function downloadAttachment(id){const e=db.entries.find(x=>x.id===id);if(!e?.attachment)return;const a=document.createElement("a");a.href=e.attachment.data;a.download=e.attachment.name;a.click();}
  function showDetail(id){
    const e=db.entries.find(x=>x.id===id);if(!e)return;
    const field=(label,value)=>`<div class="detail-item"><span>${label}</span><b>${esc(value||"—")}</b></div>`;
    const section=(title,content)=>`<section class="detail-section"><h4>${title}</h4><div class="detail-grid">${content}</div></section>`;
    let html=section("Identification",field("Identification de l’opération",e.operation_code||"—")+field("Entreprise",companyName(e.company_id))+field("Structure",e.department)+field("Type de registre",e.type)+field("Date et heure de déclaration",fmt(e.declaration_at||e.operation_start_at||e.performed_at))+field("Date et heure de début",fmt(e.operation_start_at||e.performed_at))+field("Date et heure de fin",fmt(e.operation_end_at))+field("Durée de l’opération",e.operation_duration_minutes?`${Math.floor(Number(e.operation_duration_minutes)/60)} h ${Number(e.operation_duration_minutes)%60} min`:"—")+field("Type de nettoyage",e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—")+field("Fin de validité du nettoyage",fmt(e.clean_valid_until))+field("Nom de l’équipement",e.equipment_name)+field("Codification équipement",e.equipment_code)+field("Catégorie équipement",e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process")+field("Valeur mesurée",e.measured_value)+field("Produit",e.product)+field("N° de lot",e.batch)+field("Produit précédent",e.previous_product||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.product||"—")+field("N° de lot du produit précédent",e.previous_batch||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.batch||"—")+field("Justification changement produit précédent",e.previous_product_override_reason||"—")+field("Nom du réalisateur",e.realizer_name)+field("Vérification requise",e.verification_exempt?"Non – AQ réalisatrice sur équipement de mesure":"Oui")+field("Enregistrement tardif",e.late_entry?"Oui":"Non")+field("Saisie système",fmt(e.system_entered_at))+field("Déclarant",e.declared_by_name||e.created_by_name)+field("Justification saisie tardive",e.late_justification));
    html+=section("Compte rendu",`<div class="detail-item detail-wide"><span>Description / opération réalisée</span><p>${esc(e.description||"—")}</p></div><div class="detail-item detail-wide"><span>Observation</span><p>${esc(e.observation||"—")}</p></div>`+field("Statut initial",e.initial_status)+field("Statut final",e.final_status)+field("Référence document",e.attachment_ref));
    const signatureLine=(level,title,by,at)=>`<div class="signature-line"><div class="signature-level"><span>${level}</span><b>${title}</b></div><div class="signature-person"><span>Signataire</span><b>${esc(by||"En attente")}</b></div><div class="signature-date"><span>Date</span><b>${esc(fmt(at))}</b></div></div>`;
    html+=`<section class="detail-section"><h4>Circuit de signature</h4><div class="signature-list">${signatureLine("Niveau 1","Réalisation",e.realization_signed_by,e.realization_signed_at)}${signatureLine("Niveau 2","Vérification de la structure",e.verification_exempt?"Non requise":e.verified_by,e.verified_at)}${signatureLine("Niveau 3","Vérification Assurance qualité",e.verification_exempt?"Non requise":e.verified_by_qa,e.verified_by_qa_at)}</div></section>`;
    html+=section("Statut de l’opération",field("Statut actuel",e.status));
    if(e.rejected_at)html+=section("Historique du retour pour correction",field("Étape concernée",e.rejected_stage)+field("Retourné par",e.rejected_by)+field("Date",fmt(e.rejected_at))+`<div class="detail-item detail-wide"><span>Motif</span><p>${esc(e.rejection_reason||"—")}</p></div>`);
    if(e.correction_history?.length)html+=section("Historique des corrections",e.correction_history.map((c,i)=>field(`Version ${i+1}`,`${fmt(c.at)} – ${c.by} – ${c.reason}`)+field(`Ancienne description V${i+1}`,c.old_value?.description||"—")+field(`Ancien signataire réalisation V${i+1}`,c.old_value?.signatures?.realization?.by||"—")+field(`Ancien vérificateur structure V${i+1}`,c.old_value?.signatures?.structure?.by||"—")+field(`Ancien vérificateur AQ V${i+1}`,c.old_value?.signatures?.qa?.by||"—")).join(""));
    if(e.status==="Annulé")html+=section("Annulation",field("Motif",e.cancellation_reason)+field("Annulée par",e.cancelled_by)+field("Date d’annulation",fmt(e.cancelled_at))+`<div class="detail-item detail-wide"><span>Justification</span><p>${esc(e.cancellation_detail||"—")}</p></div>`);
    if(e.attachment)html+=section("Pièce jointe",field("Nom du fichier",e.attachment.name)+field("Taille",`${Math.round(e.attachment.size/1024)} Ko`)+`<div class="detail-item detail-wide"><button class="secondary" id="detailDownloadAttachment">Télécharger la pièce jointe</button></div>`);
    $("detailContent").innerHTML=html;const acts=[];if(!e.verification_exempt&&e.status!=="Annulé"){if(!e.realization_signed_at&&e.created_by_id===currentUser.id)acts.push(`<button class="primary" id="detailRealize">Signer la réalisation</button>`);if(canVerifyStructure(e))acts.push(`<button class="primary" id="detailVerify">Vérifier</button>`);if(e.verified_at&&!e.verified_by_qa_at&&isQA()&&e.realization_signed_by_id!==currentUser.id&&e.verified_by_id!==currentUser.id)acts.push(`<button class="primary" id="detailVerifyQA">Vérifier (AQ)</button>`);if((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ")||(currentUser.level==="verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"))acts.push(`<button class="danger-btn" id="detailReject">Refuser / retourner</button>`);}if(isQA()&&e.type==="Nettoyage équipement"&&e.cleaning_subtype==="major"&&(e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ"))acts.push(`<button class="secondary" id="editCleanValidity">Modifier la date de fin de validité</button>`);acts.unshift(`<button class="secondary" id="detailExportPdf">Exporter les détails en PDF</button>`);$("detailActions").innerHTML=acts.join("");if($("detailExportPdf"))$("detailExportPdf").onclick=()=>exportEntryDetailPdf(id);if($("detailRealize"))$("detailRealize").onclick=()=>{ $("detailDialog").close();openSignature(id,"realize");};if($("detailVerify"))$("detailVerify").onclick=()=>{$("detailDialog").close();openSignature(id,"verify");};if($("detailVerifyQA"))$("detailVerifyQA").onclick=()=>{$("detailDialog").close();openSignature(id,"verifyqa");};if($("detailReject"))$("detailReject").onclick=()=>{$("detailDialog").close();openReviewDialog(id,"reject");};if($("editCleanValidity"))$("editCleanValidity").onclick=()=>editCleanValidity(id);if(e.attachment)$("detailDownloadAttachment").onclick=()=>downloadAttachment(id);$("detailDialog").showModal();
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
  function getArchive(){return {application:"E-Logbook GMP",version:"7.8",mode:"Cloud – PostgreSQL",exported_at:new Date().toISOString(),exported_by:currentUser?.full_name||"—",notice:"Export généré depuis QUALEXA E-Logbook.",users:db.users,companies:db.companies,equipment:db.equipment,entries:db.entries,audit_events:db.audit_events,operation_counters:db.operation_counters||{},settings:db.settings||{cleaning_validity_days:7,company_structure:{}}};}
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
    ["Type d’opération","type"],["Description / opération réalisée","description"],["Produit","product"],["N° de lot","batch"],["Réalisateur","realizer_name"],["Vérificateur structure","verified_by"],["Vérificateur AQ","verified_by_qa"],["Observation","observation"],["Identification de l’opération","operation_code"]
  ];
  function exportColumns(mode="complete",equipmentType=null,entries=[]){const base=mode==="necessary"?NECESSARY_EXPORT_COLUMNS:CSV_COLUMNS;const hasMeasurement=equipmentType==="measurement"||(!equipmentType&&entries.some(e=>e.equipment_type==="measurement"));return base.filter(c=>c[1]!=="measured_value"||hasMeasurement);}
  function csvValue(e,key){const start=e.operation_start_at||e.performed_at,end=e.operation_end_at,decl=e.declaration_at||e.system_entered_at||e.created_at;if(key==="equipment_type_label")return e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process";if(key==="cleaning_subtype_label")return e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"";if(key==="start_date")return datePart(start);if(key==="start_time")return timePart(start);if(key==="end_date")return datePart(end);if(key==="end_time")return timePart(end);if(key==="declaration_datetime")return decl?fmt(decl):"";if(key==="correction_count")return e.correction_history?.length||0;if(key==="late_entry")return e.late_entry?"Oui":"Non";if(key==="verification_exempt")return e.verification_exempt?"Non requise":"Requise";if(key==="measured_value"&&e.equipment_type!=="measurement")return null;return e[key]??"";}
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
    const columns=exportColumns(mode,null,filtered);
    const content=groups.map(({eq,rows})=>`<section class="equipment-report"><h2>${esc(eq.code)} – ${esc(eq.name)}</h2><p>Structure : ${esc(eq.department)} · Type : ${eq.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process"}</p>${rows.length?`<table><thead><tr>${columns.map(c=>`<th>${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${rows.map(e=>`<tr>${columns.map(c=>`<td>${esc(csvValue(e,c[1])||"—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`:`<p>Aucune opération pour cet équipement sur la période.</p>`}</section>`).join("");
    const w=window.open("","_blank");if(!w){toast("Autorisez les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registres E-Logbook GMP</title><style>@page{size:A4 landscape;margin:9mm}*{box-sizing:border-box}body{font:8px Arial;color:#172b3d}h1{font-size:16px;margin:0 0 5px}h2{font-size:11px;margin:12px 0 3px;color:#174d78}.meta{font-size:8px;color:#4b6072;margin-bottom:10px}.equipment-report{margin-bottom:14px;break-inside:auto}table{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:5px}th,td{border:1px solid #cbd5df;padding:3px;text-align:left;vertical-align:top;overflow-wrap:anywhere}th{background:#eaf0f5;font-size:7px}td{font-size:7px}.footer{margin-top:12px;font-size:7px;color:#647789}</style></head><body><h1>E-Logbook GMP – Extraction des registres (${mode==="necessary"?"nécessaire":"complète"})</h1><div class="meta">Période : ${esc(from)} au ${esc(to)} · Généré le : ${esc(fmt(new Date()))} · Généré par : ${esc(currentUser.full_name)} · ${filtered.length} opération(s)</div>${content}<p class="footer">Document extrait du registre QUALEXA E-Logbook.</p><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();audit("EXPORT_PDF","entries","local",`Extraction PDF ${mode} – ${filtered.length} opération(s)`);$("reportExportMessage").textContent="Rapport A4 ouvert dans une nouvelle fenêtre. Choisissez « Enregistrer au format PDF » dans la boîte d’impression.";
  }
  function applyArchive(a){let users=Array.isArray(a.users)?a.users.filter(u=>u.username!=="admin"&&u.id!=="local-admin"):[];users.unshift({...adminSeed});const equipment=a.equipment||[];const entries=(a.entries||[]).map(e=>{const eq=equipment.find(x=>x.id===e.equipment_id)||e.equipment||{};return {...e,department:e.department||eq.department||"Production",equipment_code:e.equipment_code||eq.code||"—",equipment_name:e.equipment_name||eq.name||"",realizer_name:e.realizer_name||e.created_by_name||"Non renseigné",realization_signed_at:e.realization_signed_at||e.signed_at||null,realization_signed_by:e.realization_signed_by||e.signed_by||null,realization_signed_by_id:e.realization_signed_by_id||e.signed_by_id||null,verified_by:e.verified_by||e.verified_by_name||null};});db={users,equipment,entries,audit_events:Array.isArray(a.audit_events)?a.audit_events:[],operation_counters:a.operation_counters||{},settings:{cleaning_validity_days:7,company_structure:{},...(a.settings||{})},companies:Array.isArray(a.companies)&&a.companies.length?a.companies:[{id:"company-default",name:"Entreprise par défaut"}]};saveDB();loadDB();}
  function importLocalFile(e){const file=e.target.files[0];if(!file)return;const reader=new FileReader();reader.onload=()=>{try{const a=JSON.parse(reader.result);if(!Array.isArray(a.equipment)||!Array.isArray(a.entries))throw new Error("Format d'archive non reconnu.");if(!confirm("Cet import remplacera toutes les données locales. Continuer ?"))return;applyArchive(a);audit("IMPORT","archive","local",`Import fichier ${file.name}`);refreshAll();toast("Archive importée.");}catch(err){toast("Import impossible : "+err.message);}finally{e.target.value="";}};reader.readAsText(file);}

  function saveCleaningValiditySetting(){if(!(isAdmin()||isModerator()))return;const companyId=$("settingsCompany").value,department=$("settingsDepartment").value;if(isModerator()&&(companyId!==currentUser.company_id||department!==currentUser.department)){toast("Paramétrage limité à votre entreprise et votre structure.");return;}const days=Math.max(1,Math.min(365,Number($("cleaningValidityDays").value)||7));db.settings.company_structure=db.settings.company_structure||{};const key=`${companyId}::${department}`,old=db.settings.company_structure[key]||{cleaning_validity_days:7};db.settings.company_structure[key]={cleaning_validity_days:days};audit("PARAMETRE_VALIDITE_NETTOYAGE","settings",key,`Durée de validité du nettoyage majeur modifiée – ${companyName(companyId)} / ${department}`,old,{cleaning_validity_days:days},`Paramètre modifié par ${currentUser.full_name}`);toast(`Durée de validité enregistrée : ${days} jour(s) pour ${companyName(companyId)} / ${department}.`);}
  function editCleanValidity(id){if(!isQA()){toast("Seule l’Assurance qualité peut modifier cette date.");return;}const entry=db.entries.find(x=>x.id===id),eq=db.equipment.find(x=>x.id===entry?.equipment_id);if(!entry||!eq||!(entry.status==="Opération vérifiée AQ"||entry.status==="Vérifié AQ")){toast("La date peut être ajustée après la vérification finale AQ.");return;}const current=(eq.clean_valid_until||entry.clean_valid_until||"").slice(0,10);const value=prompt("Nouvelle date de fin de validité (AAAA-MM-JJ) :",current);if(value===null)return;if(!/^\d{4}-\d{2}-\d{2}$/.test(value)||Number.isNaN(new Date(value).getTime())){toast("Date invalide.");return;}const old=eq.clean_valid_until||entry.clean_valid_until||null;eq.clean_valid_until=new Date(value+"T23:59:59").toISOString();entry.clean_valid_until=eq.clean_valid_until;entry.clean_validity_modified_by=currentUser.full_name;entry.clean_validity_modified_at=new Date().toISOString();audit("MODIFICATION_FIN_VALIDITE_NETTOYAGE","equipment",eq.id,`Date de fin de validité modifiée pour ${eq.code}`,{clean_valid_until:old},{clean_valid_until:eq.clean_valid_until,by:currentUser.full_name},"Modification par Assurance qualité");saveDB();refreshAll();showDetail(id);}
  function updateDangerControls(){
    const action=$("dangerAction").value,needsEquipment=action==="entries_equipment";
    $("dangerEquipmentField").classList.toggle("hidden",!needsEquipment);
    const selectedEquipment=$("dangerEquipmentSelect").value;$("dangerEquipmentSelect").innerHTML='<option value="">Sélectionner un équipement…</option>'+db.equipment.slice().sort((a,b)=>a.code.localeCompare(b.code,"fr")).map(eq=>`<option value="${esc(eq.id)}">${esc(eq.code)} – ${esc(eq.name)} (${esc(eq.department)})</option>`).join("");if(db.equipment.some(eq=>eq.id===selectedEquipment))$("dangerEquipmentSelect").value=selectedEquipment;
    const descriptions={entries_all:"Supprime toutes les opérations et leurs registres. Les équipements, les comptes, les paramètres et l’historique d’audit sont conservés.",entries_equipment:"Supprime uniquement les opérations associées à l’équipement sélectionné. L’équipement et les comptes sont conservés.",equipment_all:"Supprime tous les équipements ainsi que toutes les opérations associées. Les comptes utilisateurs et l’historique d’audit sont conservés.",all_data:"Réinitialise les équipements, les opérations, les comptes utilisateurs non système et l’historique d’audit. Le compte administrateur initial est conservé pour permettre une nouvelle connexion."};
    $("dangerDescription").textContent=descriptions[action]||"Choisis une action pour afficher son périmètre.";
    $("executeDangerAction").disabled=!action||(needsEquipment&&!$("dangerEquipmentSelect").value);
  }
  function executeDangerAction(){
    if(!isAdmin()){toast("Action réservée à l’administrateur.");return;}
    const action=$("dangerAction").value,eqId=$("dangerEquipmentSelect").value,eq=db.equipment.find(x=>x.id===eqId);
    if(!action||(action==="entries_equipment"&&!eq)){toast("Sélectionne une action et, si nécessaire, un équipement.");return;}
    const config={entries_all:{phrase:"SUPPRIMER TOUS LES REGISTRES",label:"tous les registres"},entries_equipment:{phrase:eq?`SUPPRIMER REGISTRE ${eq.code}`:"",label:eq?`les registres de ${eq.code}`:""},equipment_all:{phrase:"SUPPRIMER ÉQUIPEMENTS ET REGISTRES",label:"tous les équipements et leurs registres"},all_data:{phrase:"REINITIALISER E-LOGBOOK",label:"toutes les données applicatives"}}[action];
    if(!config)return;
    const typed=prompt(`ATTENTION : cette action supprimera ${config.label}.\n\nPour confirmer, saisissez exactement :\n${config.phrase}`);
    if(typed!==config.phrase){if(typed!==null)toast("Confirmation incorrecte. Aucune donnée n’a été supprimée.");return;}
    let removedEntries=0,removedEquipment=0;
    if(action==="entries_all"){
      removedEntries=db.entries.length;db.entries=[];
      audit("DANGER_DELETE_ALL_REGISTERS","entries","all",`${removedEntries} registre(s) supprimé(s). Équipements et comptes conservés.`,{entries:removedEntries},{entries:0},"Suppression demandée par l’administrateur");
    }else if(action==="entries_equipment"){
      const before=db.entries.length;db.entries=db.entries.filter(e=>e.equipment_id!==eq.id&&e.equipment_code!==eq.code);removedEntries=before-db.entries.length;
      audit("DANGER_DELETE_EQUIPMENT_REGISTERS","equipment",eq.id,`${removedEntries} registre(s) supprimé(s) pour ${eq.code}. Équipement conservé.`,{entries:removedEntries},{entries:0},"Suppression demandée par l’administrateur");
    }else if(action==="equipment_all"){
      removedEntries=db.entries.length;removedEquipment=db.equipment.length;db.entries=[];db.equipment=[];
      audit("DANGER_DELETE_EQUIPMENT_AND_REGISTERS","application","all",`${removedEquipment} équipement(s) et ${removedEntries} registre(s) supprimés. Comptes conservés.`,{equipment:removedEquipment,entries:removedEntries},{equipment:0,entries:0},"Suppression demandée par l’administrateur");
    }else if(action==="all_data"){
      removedEntries=db.entries.length;removedEquipment=db.equipment.length;const removedUsers=db.users.filter(u=>u.role!=="admin").length;
      db.entries=[];db.equipment=[];db.users=[{...adminSeed}];db.audit_events=[];db.operation_counters={};
      audit("DANGER_RESET_ALL_DATA","application","all",`Réinitialisation complète : ${removedEquipment} équipement(s), ${removedEntries} registre(s), ${removedUsers} compte(s) utilisateur supprimés. Compte administrateur système conservé.`,null,{equipment:0,entries:0,users:1},"Réinitialisation demandée par l’administrateur");
    }
    saveDB();refreshAll();$("dangerAction").value="";updateDangerControls();toast(`Suppression effectuée : ${removedEntries} registre(s)${removedEquipment?`, ${removedEquipment} équipement(s)`:""}.`);
  }
  function openUserDialog(id){if(!canManageUsers())return;const form=$("userForm");form.reset();const user=id?db.users.find(u=>u.id===id):null;if(user&&!canManageScopedUser(user)){toast("Compte hors de votre périmètre d’administration.");return;}const companyChoices=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);$("userCompany").innerHTML=companyChoices.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");const companyId=user?.company_id||currentUser.company_id||companyChoices[0]?.id;form.elements.company_id.value=companyId||"";const structures=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=structures.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");form.elements.department.value=user?.department||currentUser.department||structures[0]?.name||"";$("userDialogTitle").textContent=user?"Modifier un compte":"Créer un compte";form.elements.id.value=user?.id||"";form.elements.full_name.value=user?.full_name||"";form.elements.username.value=user?.username||"";form.elements.password.value="";form.elements.password.required=!user;form.elements.password.minLength=12;form.elements.level.value=user?.level==="operator"?"realizer":(user?.level||"realizer");form.elements.active.value=String(user?.active!==false);refreshRoleOptions();if(user)form.elements.role.value=user.role;form.elements.username.readOnly=!!user;const moderator=isModerator();$("userCompany").disabled=moderator;$("userDepartment").disabled=moderator;$("userActiveField").classList.toggle("hidden",moderator);form.elements.level.disabled=moderator&&!!user;const modOption=form.elements.level.querySelector('option[value="moderator"]');if(modOption)modOption.disabled=moderator;const qaOption=form.elements.level.querySelector('option[value="qa"]');if(qaOption)qaOption.disabled=moderator;$("userDialog").showModal();}
function refreshRoleOptions(){const level=$("userLevel").value;if(level==="qa"){$("userRoleSelect").innerHTML='<option value="quality_assurance">Assurance qualité – Vérificateur AQ</option>';return;}$("userRoleSelect").innerHTML='<option value="user">Compte utilisateur</option>';}
  async function saveUser(e){e.preventDefault();if(!canManageUsers())return;const d=Object.fromEntries(new FormData(e.target).entries()),id=d.id,username=d.username.trim().toLowerCase(),existing=id?db.users.find(u=>u.id===id):null;if(existing&&!canManageScopedUser(existing)){toast("Compte hors de votre périmètre.");return;}if(!id&&db.users.some(u=>u.username.toLowerCase()===username)){toast("Cet identifiant existe déjà.");return;}if(!existing&&d.password.length<12){toast("Le mot de passe doit contenir au moins 12 caractères.");return;}if(existing&&d.password&&d.password.length<12){toast("Le nouveau mot de passe doit contenir au moins 12 caractères.");return;}const level=isModerator()?(existing?.level||"operator"):(d.level==="realizer"?"operator":d.level),companyId=isModerator()?currentUser.company_id:d.company_id,department=isModerator()?currentUser.department:d.department;const structure=db.structures.find(s=>s.company_id===companyId&&s.name===department&&s.active!==false);if(!structure){toast("Structure introuvable dans cette entreprise.");return;}if(isModerator()&&(level!=="operator"||companyId!==currentUser.company_id||structure.id!==currentUser.structure_id)){toast("Le modérateur peut uniquement gérer les comptes opérateurs de sa structure.");return;}if(level==="moderator"&&!isAdmin()){toast("Seul l’administrateur global peut attribuer le rôle de modérateur.");return;}const role=level==="qa"?"quality_assurance":"user";const payload={full_name:d.full_name.trim()};if(!existing){Object.assign(payload,{username,level,role});if(!isModerator())Object.assign(payload,{company_id:companyId,structure_id:structure.id,active:d.active==="true"});}else if(!isModerator()){Object.assign(payload,{level,role,company_id:companyId,structure_id:structure.id,active:d.active==="true"});}if(d.password)payload.password=d.password;try{if(existing)await apiFetch(`/api/users/${encodeURIComponent(id)}`,{method:"PATCH",body:JSON.stringify(payload)});else await apiFetch("/api/users",{method:"POST",body:JSON.stringify(payload)});await loadCloudData();$("userDialog").close();refreshAll();toast(existing?"Compte modifié dans le Cloud.":"Compte créé dans le Cloud.");}catch(error){toast(error.message||"Enregistrement du compte impossible.");}}
  init();
})();
