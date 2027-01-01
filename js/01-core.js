/* Socle commun : données locales, références, audit et navigation. */


  const $ = id => document.getElementById(id);
  const bindElement = (id,...args) => { const element=$(id); if(!element){console.error(`[Q-Logbook] Élément HTML #${id} absent : écouteur ${args[0]} non attaché.`); return false;} element.addEventListener(...args); return true; };
  const DEPARTMENTS = window.QUALEXA_OPERATION_CATALOG?.DEPARTMENTS || ["Production", "Maintenance", "Contrôle qualité", "Métrologie", "Utilité", "Gestion de stock"];
  const USER_DEPARTMENTS = window.QUALEXA_OPERATION_CATALOG?.USER_DEPARTMENTS || [...DEPARTMENTS, "Assurance qualité"];
  const OPERATION_DOMAINS = window.QUALEXA_OPERATION_CATALOG?.OPERATION_DOMAINS || [
    {name:"Production",types:[{name:"Pesée",structures:["Production"]},{name:"Fabrication",structures:["Production"]},{name:"Conditionnement",structures:["Production"]},{name:"Suivi des vracs",structures:["Production"]}]},
    {name:"Nettoyage et vide de ligne",types:[{name:"Nettoyage équipement",structures:["Production","Maintenance","Contrôle qualité","Métrologie","Utilité"]},{name:"Vide de ligne",structures:["Production"]},{name:"Nettoyage local",structures:["Production","Maintenance","Contrôle qualité","Métrologie","Utilité"]}]},
    {name:"Contrôle qualité et IPC",types:[{name:"Contrôle en cours de production (IPC)",structures:["Production","Contrôle qualité"]},{name:"Contrôle qualité",structures:["Contrôle qualité"]},{name:"Contrôle inopiné",structures:["Production","Contrôle qualité"]},{name:"Analyse / Essai",structures:["Contrôle qualité"]},{name:"Préparation des réactifs",structures:["Contrôle qualité"]},{name:"Gestion des réactifs",structures:["Contrôle qualité"]},{name:"Utilisation instrument CQ",structures:["Contrôle qualité"]},{name:"Étalonnage",structures:["Contrôle qualité","Métrologie"]},{name:"Vérification métrologique",structures:["Contrôle qualité","Métrologie"]}]},
    {name:"Prélèvements et investigations AQ",types:[{name:"Prélèvement",structures:["Production","Contrôle qualité","Utilité"]},{name:"Prélèvement pour investigation AQ",structures:["Production","Contrôle qualité"]},{name:"Intervention qualité",structures:["Contrôle qualité"]}]},
    {name:"Interventions et maintenance",types:[{name:"Maintenance préventive",structures:["Maintenance","Métrologie","Utilité"]},{name:"Maintenance corrective",structures:["Maintenance","Métrologie","Utilité"]},{name:"Intervention technique",structures:["Maintenance","Métrologie","Utilité"]},{name:"Intervention d’opérateur",structures:["Production","Maintenance","Utilité"]},{name:"Intervention maintenance",structures:["Maintenance","Métrologie","Utilité"]},{name:"Remplacement de pièces",structures:["Maintenance","Utilité"]},{name:"Suivi des pièces de rechange",structures:["Maintenance","Utilité"]},{name:"Contrôle des alarmes",structures:["Maintenance","Utilité"]},{name:"Intervention de prestataire",structures:["Maintenance","Métrologie","Utilité"]}]},
    {name:"Métrologie et qualification",types:[{name:"Calibrage",structures:["Contrôle qualité","Métrologie"]},{name:"Qualification équipement",structures:["Maintenance","Métrologie","Utilité"]}]},
    {name:"Utilités",types:[{name:"Surveillance des paramètres",structures:["Utilité"]},{name:"Relevé des compteurs",structures:["Utilité"]},{name:"Utilités – relevé",structures:["Utilité"]}]},
    {name:"Autres opérations",types:[{name:"Utilisation équipement",structures:["Production","Maintenance","Contrôle qualité","Métrologie","Utilité"]},{name:"Autre",structures:["Production","Maintenance","Contrôle qualité","Métrologie","Utilité"]}]}
  ];
  const TYPES = window.QUALEXA_OPERATION_CATALOG?.TYPES || [...new Set(OPERATION_DOMAINS.flatMap(domain=>domain.types.map(type=>type.name)))];
  const operationDomainsForStructure = window.QUALEXA_OPERATION_CATALOG?.operationDomainsForStructure || function operationDomainsForStructure(structureName){
    return OPERATION_DOMAINS.map(domain=>({...domain,types:domain.types.filter(type=>type.structures.includes(structureName))})).filter(domain=>domain.types.length);
  };
  const LOCAL_KEY = "elogbook_local_gmp_v3";
  let currentMode = "local";

  // DEV ONLY: la zone de danger est volontairement disponible pendant le développement local.
  // Avant tout passage en production, définir DEV_MODE à false et réévaluer explicitement
  // les actions destructives ainsi que leur exposition dans l’interface.
  const DEV_MODE = true;

  const MAX_FILE = 1024 * 1024;
  const $all = sel => [...document.querySelectorAll(sel)];
  const $$ = sel => [...document.querySelectorAll(sel)];
  const localId = () => crypto.randomUUID ? crypto.randomUUID() : `id-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const fmt = d => d ? new Date(d).toLocaleString("fr-FR") : "—";
  const datePart = d => d ? new Date(d).toLocaleDateString("fr-FR") : "—";
  const timePart = d => d ? new Date(d).toLocaleTimeString("fr-FR",{hour:"2-digit",minute:"2-digit"}) : "—";
  const toast = msg => { const el=$("toast"), modal=document.querySelector("dialog:modal"); if(modal && !modal.contains(el)) modal.appendChild(el); else if(!modal && el.parentElement!==document.body) document.body.appendChild(el); el.textContent=msg; el.classList.add("show"); clearTimeout(el._hideTimer); el._hideTimer=setTimeout(()=>{el.classList.remove("show");if(el.parentElement!==document.body)document.body.appendChild(el);},3800); };
  let localStorageRecoveryRequired = false;
  let db = { users: [], equipment: [], products: [], entries: [], audit_events: [], operation_counters: {}, reference_counters: {}, db_revision:0, settings: { cleaning_validity_days: 7, company_structure: {} }, companies: [{id:"company-default",name:"Entreprise par défaut"}], structures:[], registers:[], operation_events:[] }, currentUser = null, activeEntry = null, signatureAction = "realize";
  // Pont de lecture unique vers l'identité et l'organisation CORE pour les solutions.
  window.QUALEXA_CORE_CONTEXT = () => {
    if (!currentUser) return null;
    const user = {...currentUser};
    delete user.password; delete user.password_hash;
    const company = db.companies.find(item => item.id === currentUser.company_id) || null;
    const structure = db.structures.find(item => item.id === currentUser.structure_id) || null;
    const users = (db.users || []).filter(item => item.active !== false && (currentUser.company_id ? item.company_id === currentUser.company_id : item.role !== "global_admin"))
      .map(item => { const copy = {...item}; delete copy.password; delete copy.password_hash; return copy; });
    return {user, company: company ? {...company} : null, structure: structure ? {...structure} : null, users};
  };
  // Collections du référentiel entreprise en mode local de développement.
  // Les données restent séparées par entreprise ; aucune écriture Neon n'est simulée ici.
  const ENTERPRISE_COLLECTIONS = Object.freeze({
    equipment: "equipment",
    products: "products",
    batches: "batches",
    materials: "raw_materials",
    packaging: "packaging_materials",
    other: "other_articles"
  });
  const enterpriseRoles = () => Array.isArray(currentUser?.roles) ? currentUser.roles : [currentUser?.role].filter(Boolean);
  const enterpriseHasRole = role => enterpriseRoles().includes(role);
  const enterpriseIsGlobalAdmin = () => enterpriseHasRole("global_admin");
  // Les habilitations récentes remplacent les anciennes uniquement pour les clés explicitement définies.
  const enterprisePermission = category => ({
    ...(currentUser?.enterprise_permissions?.[category] || {}),
    ...(currentUser?.master_data_permissions?.[category] || {})
  });
  const enterpriseRecordInScope = record => {
    if (enterpriseIsGlobalAdmin()) return true;
    if (!currentUser?.company_id || record?.company_id !== currentUser.company_id) return false;

    // Le périmètre site est un verrou indépendant du périmètre structure.
    const assignedSite = String(currentUser.site_id || "").trim();
    const recordSites = Array.isArray(record?.site_ids) ? record.site_ids.map(String) : [];
    if (assignedSite && record?.site_id && String(record.site_id) !== assignedSite && !recordSites.includes(assignedSite)) return false;
    if (assignedSite && !record?.site_id && recordSites.length && !recordSites.includes(assignedSite)) return false;

    // Les articles sans structure sont des références d'entreprise (ex. produits et matières premières).
    // Les références rattachées à une structure restent limitées aux structures autorisées de l'utilisateur.
    const recordStructure = String(record?.structure_id || "").trim();
    if (!recordStructure || enterpriseHasRole("structure_moderator")) return true;

    if (enterpriseHasRole("quality_assurance")) {
      const authorized = Array.isArray(currentUser.authorized_structure_ids)
        ? currentUser.authorized_structure_ids.map(String)
        : [];
      const allowed = authorized.length
        ? authorized
        : [String(currentUser.structure_id || "").trim()].filter(Boolean);
      return allowed.includes(recordStructure);
    }

    const assignedStructure = String(currentUser.structure_id || "").trim();
    if (enterpriseHasRole("structure_verifier") || enterpriseHasRole("collaborator")) {
      return Boolean(assignedStructure && recordStructure === assignedStructure);
    }
    // Les rôles non identifiés ne reçoivent pas implicitement un accès aux références structurelles.
    return false;
  };
  const enterpriseCapabilities = category => {
    const valid = Object.prototype.hasOwnProperty.call(ENTERPRISE_COLLECTIONS, category);
    const permission = enterprisePermission(category);
    const inCompany = enterpriseIsGlobalAdmin() || Boolean(currentUser?.company_id);
    return {
      read: valid && inCompany && permission.read !== false,
      create: valid && inCompany && (enterpriseIsGlobalAdmin() || permission.create === true),
      update: valid && inCompany && (enterpriseIsGlobalAdmin() || permission.update === true)
    };
  };
  window.QUALEXA_ENTERPRISE_DATA = Object.freeze({
    capabilities(category) { return {...enterpriseCapabilities(category)}; },
    list(category) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) {
        if (!window.QUALEXA_ENTERPRISE_API?.list) throw new Error("Service CORE distant indisponible.");
        return window.QUALEXA_ENTERPRISE_API.list(category, currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      }
      const rights = enterpriseCapabilities(category);
      if (!rights.read) throw Object.assign(new Error("Accès au référentiel refusé."), {code:"FORBIDDEN"});
      const collection = db[ENTERPRISE_COLLECTIONS[category]] || [];
      return collection.filter(record => !record.deleted && enterpriseRecordInScope(record))
        .map(record => JSON.parse(JSON.stringify(record)));
    },
    create(category, input = {}) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) {
        if (!window.QUALEXA_ENTERPRISE_API?.create) throw new Error("Service CORE distant indisponible.");
        return window.QUALEXA_ENTERPRISE_API.create(category, input, currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      }
      const rights = enterpriseCapabilities(category);
      if (!rights.create) throw Object.assign(new Error("Le droit de création n'est pas attribué."), {code:"FORBIDDEN"});
      const companyId = enterpriseIsGlobalAdmin() ? String(input.company_id || currentUser?.company_id || "") : currentUser.company_id;
      if (!companyId || !db.companies.some(company => company.id === companyId)) throw new Error("Entreprise de rattachement invalide.");
      if (!enterpriseIsGlobalAdmin() && input.company_id && input.company_id !== currentUser.company_id) throw Object.assign(new Error("Entreprise hors périmètre."), {code:"FORBIDDEN"});
      const name = String(input.name || input.label || "").trim();
      const code = String(input.code || input.reference || input.lot_number || "").trim();
      if (!name || !code) throw new Error("Le nom et la référence sont obligatoires.");
      const collectionName = ENTERPRISE_COLLECTIONS[category];
      db[collectionName] = Array.isArray(db[collectionName]) ? db[collectionName] : [];
      if (db[collectionName].some(record => record.company_id === companyId && String(record.code || record.reference || record.lot_number || "").toLowerCase() === code.toLowerCase() && !record.deleted)) {
        throw new Error("Cette référence existe déjà dans l'entreprise.");
      }
      const now = new Date().toISOString();
      const snapshot = JSON.stringify(db);
      const record = {
        ...input, id: localId(), company_id: companyId, code, name,
        created_at: now, updated_at: now,
        created_by: currentUser.id, updated_by: currentUser.id, deleted: false
      };
      delete record.password; delete record.password_hash;
      db[collectionName].push(record);
      if (!saveDB()) { db = JSON.parse(snapshot); throw new Error("Enregistrement local impossible ; aucune modification conservée."); }
      audit("CREATE_MASTER_DATA", collectionName, record.id, "Création de la référence " + code + " – " + name + ".", null, record, "Création via Enterprise Hub");
      return JSON.parse(JSON.stringify(record));
    },
    update(category, id, changes = {}) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) {
        if (!window.QUALEXA_ENTERPRISE_API?.update) throw new Error("Service CORE distant indisponible.");
        return window.QUALEXA_ENTERPRISE_API.update(category, id, changes, currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      }
      const rights = enterpriseCapabilities(category);
      if (!rights.update) throw Object.assign(new Error("Le droit de modification n'est pas attribué."), {code:"FORBIDDEN"});
      const collectionName = ENTERPRISE_COLLECTIONS[category];
      const record = (db[collectionName] || []).find(item => item.id === id && !item.deleted && enterpriseRecordInScope(item));
      if (!record) throw Object.assign(new Error("Référence introuvable ou hors périmètre."), {code:"NOT_FOUND"});
      const snapshot = JSON.stringify(db);
      const before = JSON.parse(JSON.stringify(record));
      const protectedKeys = new Set(["id", "company_id", "created_at", "created_by", "deleted", "deleted_at", "deleted_by"]);
      Object.entries(changes).forEach(([key, value]) => { if (!protectedKeys.has(key)) record[key] = value; });
      record.updated_at = new Date().toISOString();
      record.updated_by = currentUser.id;
      const code = String(record.code || record.reference || record.lot_number || "").trim();
      const name = String(record.name || record.label || "").trim();
      if (!code || !name) { Object.assign(record, before); throw new Error("Le nom et la référence sont obligatoires."); }
      if ((db[collectionName] || []).some(item => item.id !== id && item.company_id === record.company_id && String(item.code || item.reference || item.lot_number || "").toLowerCase() === code.toLowerCase() && !item.deleted)) {
        Object.assign(record, before); throw new Error("Cette référence existe déjà dans l'entreprise.");
      }
      if (!saveDB()) { db = JSON.parse(snapshot); throw new Error("Modification locale impossible ; les données précédentes sont conservées."); }
      audit("UPDATE_MASTER_DATA", collectionName, record.id, "Modification de la référence " + code + " – " + name + ".", before, record, "Modification via Enterprise Hub");
      return JSON.parse(JSON.stringify(record));
    },
    listCompanyUsers() {
      if (window.QUALEXA_SERVER_AUTHENTICATED) {
        if (!window.QUALEXA_ENTERPRISE_API?.listCompanyUsers) throw new Error("Service CORE distant indisponible.");
        return window.QUALEXA_ENTERPRISE_API.listCompanyUsers(currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      }
      const manager = enterpriseIsGlobalAdmin() || (enterpriseRoles().includes("structure_moderator") && Boolean(currentUser?.company_id));
      if (!manager) throw Object.assign(new Error("Gestion des utilisateurs non autorisée."), {code:"FORBIDDEN"});
      return (db.users || []).filter(user => user.deleted !== true && user.id !== "local-admin" &&
        (enterpriseIsGlobalAdmin() || user.company_id === currentUser.company_id) &&
        !(Array.isArray(user.roles) ? user.roles : [user.role]).includes("global_admin"))
        .map(user => { const copy = JSON.parse(JSON.stringify(user)); delete copy.password; delete copy.password_hash; return copy; });
    },
    listSites() {
      if (window.QUALEXA_SERVER_AUTHENTICATED) return window.QUALEXA_ENTERPRISE_API.listSites(currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      return (db.sites || []).filter(site=>site.company_id===currentUser?.company_id&&site.active!==false).map(site=>JSON.parse(JSON.stringify(site)));
    },
    createSite(input={}) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) return window.QUALEXA_ENTERPRISE_API.createSite(input,currentUser?.company_id||window.QUALEXA_ENTERPRISE_COMPANY_ID||"");
      throw new Error("La gestion des sites nécessite le service CORE serveur.");
    },
    updateSite(id,changes={}) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) return window.QUALEXA_ENTERPRISE_API.updateSite(id,changes,currentUser?.company_id||window.QUALEXA_ENTERPRISE_COMPANY_ID||"");
      throw new Error("La gestion des sites nécessite le service CORE serveur.");
    },
    setUserSiteAccess(userId,siteIds=[]) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) return window.QUALEXA_ENTERPRISE_API.setUserSiteAccess(userId,siteIds,currentUser?.company_id||window.QUALEXA_ENTERPRISE_COMPANY_ID||"");
      throw new Error("La gestion des accès multi-sites nécessite le service CORE serveur.");
    },
    setUserPermissions(userId, permissions = {}) {
      if (window.QUALEXA_SERVER_AUTHENTICATED) {
        if (!window.QUALEXA_ENTERPRISE_API?.setUserPermissions) throw new Error("Service CORE distant indisponible.");
        return window.QUALEXA_ENTERPRISE_API.setUserPermissions(userId, permissions, currentUser?.company_id || window.QUALEXA_ENTERPRISE_COMPANY_ID || "");
      }
      const manager = enterpriseIsGlobalAdmin() || (enterpriseRoles().includes("structure_moderator") && Boolean(currentUser?.company_id));
      if (!manager) throw Object.assign(new Error("Gestion des habilitations non autorisée."), {code:"FORBIDDEN"});
      const target = (db.users || []).find(user => user.id === userId && user.id !== "local-admin" &&
        (enterpriseIsGlobalAdmin() || user.company_id === currentUser.company_id));
      if (!target) throw Object.assign(new Error("Compte introuvable ou hors périmètre."), {code:"NOT_FOUND"});
      const targetRoles = Array.isArray(target.roles) ? target.roles : [target.role].filter(Boolean);
      if (!enterpriseIsGlobalAdmin() && targetRoles.some(role => ["global_admin","structure_moderator"].includes(role))) {
        throw Object.assign(new Error("Un modérateur ne peut pas modifier les habilitations d'un autre administrateur."), {code:"FORBIDDEN"});
      }
      const before = JSON.parse(JSON.stringify(target.master_data_permissions || {}));
      const next = {};
      Object.keys(ENTERPRISE_COLLECTIONS).forEach(category => {
        const item = permissions[category] || {};
        next[category] = {create:item.create === true, update:item.update === true};
      });
      target.master_data_permissions = next;
      target.master_data_permissions_updated_at = new Date().toISOString();
      target.master_data_permissions_updated_by = currentUser.id;
      if (!saveDB()) { target.master_data_permissions = before; throw new Error("Enregistrement des habilitations impossible."); }
      audit("UPDATE_MASTER_DATA_PERMISSIONS", "users", target.id, "Mise à jour des habilitations du référentiel entreprise pour " + (target.full_name || target.username) + ".", before, next, "Attribution par l'administration entreprise");
      return JSON.parse(JSON.stringify(next));
    }
  });
  let dbWriteConflict=false,lastPersistedSnapshot=null,auditHashQueue=Promise.resolve();
  const adminSeed = { id:"local-admin", username:"admin", password:"adminadmin", full_name:"Administrateur", role:"global_admin", department:"Toutes les structures", company_id:null, active:true };

  let attachmentDbPromise=null;
  function openAttachmentDatabase(){
    if(!window.indexedDB)return Promise.reject(new Error("IndexedDB indisponible dans ce navigateur."));
    if(attachmentDbPromise)return attachmentDbPromise;
    attachmentDbPromise=new Promise((resolve,reject)=>{const request=indexedDB.open("qualexa_elogbook_attachments",1);request.onupgradeneeded=()=>{const database=request.result;if(!database.objectStoreNames.contains("attachments"))database.createObjectStore("attachments",{keyPath:"id"});};request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Ouverture IndexedDB impossible."));});
    return attachmentDbPromise;
  }
  async function storeAttachmentFile(file){
    if(!file||file.size>MAX_FILE)throw new Error("Fichier absent ou supérieur à 1 Mo.");
    if(typeof crypto==="undefined"||!crypto.subtle?.digest)throw new Error("WebCrypto est nécessaire pour calculer l’empreinte SHA-256 du fichier.");
    const buffer=await file.arrayBuffer(),digest=await crypto.subtle.digest("SHA-256",buffer),sha256=[...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join(""),id=localId(),metadata={id,name:file.name,type:file.type||"application/octet-stream",size:file.size,sha256,created_at:new Date().toISOString()};
    const database=await openAttachmentDatabase();
    await new Promise((resolve,reject)=>{const transaction=database.transaction("attachments","readwrite");transaction.objectStore("attachments").put({...metadata,blob:new Blob([buffer],{type:metadata.type})});transaction.oncomplete=resolve;transaction.onerror=()=>reject(transaction.error||new Error("Écriture IndexedDB impossible."));transaction.onabort=()=>reject(transaction.error||new Error("Transaction IndexedDB annulée."));});
    return metadata;
  }
  async function getAttachmentBlob(id){
    if(!id)return null;const database=await openAttachmentDatabase();
    return new Promise((resolve,reject)=>{const request=database.transaction("attachments","readonly").objectStore("attachments").get(id);request.onsuccess=()=>resolve(request.result?.blob||null);request.onerror=()=>reject(request.error||new Error("Lecture IndexedDB impossible."));});
  }
  // Charge les données locales et complète les étapes de workflow manquantes des anciennes opérations.
  function loadDB(){
    let raw=null;
    try { raw=localStorage.getItem(LOCAL_KEY)||localStorage.getItem("elogbook_local_gmp_v2");if(!raw)raw=localStorage.getItem("elogbook_local_gmp_v1");const saved=JSON.parse(raw||"null"); if(saved&&typeof saved==="object") db={users:Array.isArray(saved.users)?saved.users:[],equipment:saved.equipment||[],products:Array.isArray(saved.products)?saved.products:[],entries:saved.entries||[],audit_events:saved.audit_events||[],operation_counters:saved.operation_counters||{},reference_counters:saved.reference_counters||{},db_revision:Number(saved.db_revision)||0,settings:{cleaning_validity_days:7,company_structure:{},...(saved.settings||{})},companies:Array.isArray(saved.companies)&&saved.companies.length?saved.companies:[{id:"company-default",name:"Entreprise par défaut"}],structures:Array.isArray(saved.structures)?saved.structures:[],registers:Array.isArray(saved.registers)?saved.registers:[],operation_events:Array.isArray(saved.operation_events)?saved.operation_events:[],reagents:Array.isArray(saved.reagents)?saved.reagents:[],spare_parts:Array.isArray(saved.spare_parts)?saved.spare_parts:[]}; else db={users:[],equipment:[],products:[],entries:[],audit_events:[],operation_counters:{},reference_counters:{},db_revision:0,settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}],structures:[],registers:[],operation_events:[],reagents:[],spare_parts:[]}; }
    catch(error) {
      let recoveryBackupKey="";
      if(raw){try{recoveryBackupKey="elogbook_local_gmp_corrupt_backup_"+Date.now();localStorage.setItem(recoveryBackupKey,raw);}catch(backupError){console.error("Sauvegarde de récupération locale impossible",backupError);}}
      localStorageRecoveryRequired=!recoveryBackupKey;
      console.error("Données locales illisibles : une copie de récupération a été tentée avant réinitialisation.",error);
      db={users:[],equipment:[],entries:[],audit_events:[],operation_counters:{},reference_counters:{},db_revision:0,settings:{cleaning_validity_days:7,company_structure:{}},companies:[{id:"company-default",name:"Entreprise par défaut"}],structures:[],registers:[],operation_events:[],reagents:[],spare_parts:[]};
      toast(recoveryBackupKey?"Données locales illisibles : une copie brute a été préservée sous "+recoveryBackupKey+". Vérifie cette copie avant de poursuivre.":"Données locales illisibles et copie de récupération impossible : toutes les écritures sont bloquées.");
    }
    // Initialise les référentiels additionnels sans toucher aux collections historiques.
    for (const collection of ["batches", "raw_materials", "packaging_materials", "other_articles"]) {
      if (!Array.isArray(db[collection])) db[collection] = [];
    }
    if (!Array.isArray(db.equipment)) db.equipment = [];
    if (!Array.isArray(db.products)) db.products = [];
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
      if(e.status==="Vérifié" && e.verified_by_qa_at)e.status="Opération vérifiée AQ"; if(e.status==="Vérifié" && !e.verified_by_qa_at) e.status="En attente de vérification AQ"; if(e.status==="En attente de vérification")e.status="En attente de vérification structure"; if(e.status==="Vérifié AQ")e.status="Opération vérifiée AQ";
      if(e.cancelled_at && e.status!=="Annulé") e.status="Annulé";
      if(!e.workflow_stage){
        const legacyStages={
          "Brouillon":"realization",
          "Retourné pour correction":"correction",
          "En attente de vérification structure":"structure_verification",
          "En attente de vérification AQ":"qa_verification",
          "Opération vérifiée AQ":"completed",
          "Annulé":"cancelled",
          "Supprimé":"deleted"
        };
        if(legacyStages[e.status])e.workflow_stage=legacyStages[e.status];
      }
      if(!e.operation_start_at)e.operation_start_at=e.performed_at||e.created_at||new Date().toISOString();
      if(!e.declaration_at)e.declaration_at=e.operation_start_at;
    });
    db.entries.forEach(e=>{ if(e.late_entry===undefined)e.late_entry=false; if(!e.system_entered_at)e.system_entered_at=e.created_at||new Date().toISOString(); });
    db.companies=Array.isArray(db.companies)&&db.companies.length?db.companies:[{id:"company-default",name:"Entreprise par défaut"}];
    const defaultCompany=db.companies[0].id;
    db.users.forEach(u=>{if(u.role!=="global_admin"&&!u.company_id)u.company_id=defaultCompany;});
    db.equipment.forEach(e=>{if(!e.company_id)e.company_id=defaultCompany;});
    db.products.forEach(product=>{if(!product.company_id)product.company_id=defaultCompany;});
    db.entries.forEach(e=>{if(!e.company_id)e.company_id=db.equipment.find(q=>q.id===e.equipment_id)?.company_id||defaultCompany;});
    db.settings=db.settings||{};db.settings.company_structure=db.settings.company_structure||{};
    if(db.settings.cleaning_validity_days!==undefined&&db.settings.cleaning_validity_days!==null&&!Object.keys(db.settings.company_structure).length){const legacyDays=Number(db.settings.cleaning_validity_days);const migratedDays=Number.isFinite(legacyDays)&&legacyDays>=0?legacyDays:7;for(const co of db.companies)for(const dep of DEPARTMENTS)db.settings.company_structure[co.id+"::"+dep]={cleaning_max_days:migratedDays};} for(const cfg of Object.values(db.settings.company_structure)){if(cfg&&cfg.cleaning_max_days===undefined&&cfg.cleaning_validity_days!==undefined)cfg.cleaning_max_days=Number(cfg.cleaning_validity_days)||0;if(cfg)delete cfg.cleaning_validity_days;} delete db.settings.cleaning_validity_days;
    assignMissingOperationCodes();
    ensurePredefinedRegisters();
    assignReadableReferences();
    // Réassocie les équipements historiques à leur structure réelle lorsqu'un identifiant manque ou est incohérent.
    for(const equipment of db.equipment){
      const exact=(db.structures||[]).find(s=>s.id===equipment.structure_id&&s.company_id===equipment.company_id&&s.name===equipment.department&&s.active!==false);
      const byCompanyAndName=(db.structures||[]).find(s=>s.company_id===equipment.company_id&&s.name===equipment.department&&s.active!==false);
      if(!exact&&byCompanyAndName)equipment.structure_id=byCompanyAndName.id;
    }
    dbWriteConflict=false;
    lastPersistedSnapshot=JSON.stringify(db);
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
    db.companies=Array.isArray(db.companies)?db.companies:[];db.structures=Array.isArray(db.structures)?db.structures:[];db.equipment=Array.isArray(db.equipment)?db.equipment:[];db.products=Array.isArray(db.products)?db.products:[];db.users=Array.isArray(db.users)?db.users:[];db.registers=Array.isArray(db.registers)?db.registers:[];db.audit_events=Array.isArray(db.audit_events)?db.audit_events:[];db.operation_events=Array.isArray(db.operation_events)?db.operation_events:[];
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
  // Empêche toute écriture lorsque les données locales sont illisibles afin de ne pas écraser la seule copie récupérable.
  function saveDB(){
    if(localStorageRecoveryRequired){toast("Sauvegarde bloquée : les données locales sont illisibles. Préserve le fichier de récupération avant toute nouvelle écriture.");return false;}
    if(currentMode!=="local")return false;
    if(dbWriteConflict){toast("Écriture refusée : une autre fenêtre a modifié les données. Recharge cette page avant de continuer.");return false;}
    const previous=lastPersistedSnapshot||localStorage.getItem(LOCAL_KEY)||null;
    try{db.db_revision=(Number(db.db_revision)||0)+1;const serialized=JSON.stringify(db);localStorage.setItem(LOCAL_KEY,serialized);lastPersistedSnapshot=serialized;return true;}
    catch(error){console.error("Local storage error",error);if(previous){try{db=JSON.parse(previous);}catch(restoreError){console.error("Rollback local impossible",restoreError);}}toast("Sauvegarde impossible (stockage saturé ou indisponible). La modification a été annulée ; exporte une archive avant de continuer.");return false;}
  }
  function commit(label,mutator){
    const snapshot=JSON.stringify(db);
    try{mutator();if(saveDB())return true;db=JSON.parse(snapshot);toast("Transaction annulée : "+label+". Les données précédentes sont conservées.");return false;}
    catch(error){db=JSON.parse(snapshot);console.error("Commit failed: "+label,error);toast("Transaction annulée : "+label+". "+(error.message||"Erreur inattendue."));return false;}
  }
  function snapshotForAudit(value){
    if(Array.isArray(value))return value.map(snapshotForAudit);
    if(!value||typeof value!=="object")return value;
    const output={};
    for(const [key,item] of Object.entries(value)){
      if(key==="attachment"&&item&&typeof item==="object"){output[key]={id:item.id||null,name:item.name||"",type:item.type||"",size:item.size||0,sha256:item.sha256||null};continue;}
      output[key]=snapshotForAudit(item);
    }
    return output;
  }
  const modularAuditRecorder = typeof window.QUALEXA_AUDIT_SERVICE?.createAuditService === "function"
    ? window.QUALEXA_AUDIT_SERVICE.createAuditService({
        getDatabase: () => db,
        getCurrentUser: () => currentUser,
        getMode: () => currentMode,
        createId: localId,
        nextReadableReference,
        save: saveDB,
        snapshotForAudit
      })
    : null;
  window.addEventListener("storage",event=>{
    if(event.key!==LOCAL_KEY||!event.newValue)return;
    try{const other=JSON.parse(event.newValue);if(Number(other.db_revision)>Number(db.db_revision)){dbWriteConflict=true;toast("Conflit multi-fenêtre détecté : une autre fenêtre a enregistré des données. Recharge la page avant toute nouvelle écriture.");}}
    catch(error){console.warn("Storage event ignored",error);}
  });
  function audit(action,table,id,summary,oldValue=null,newValue=null,reason="",actor=null){
    if(modularAuditRecorder){
      const saved=modularAuditRecorder(action,table,id,summary,oldValue,newValue,reason,actor);
      if(saved)queueAuditHashChain();
      return saved;
    }
    const entry=table==="entries"?db.entries.find(e=>e.id===id):null;
    const equipment=table==="equipment"?db.equipment.find(e=>e.id===id):null;
    const user=table==="users"?db.users.find(u=>u.id===id):null;
    const masterRecord=["products","batches","raw_materials","packaging_materials","other_articles"].includes(table)?(db[table]||[]).find(item=>item.id===id):null;
    const companyId=entry?.company_id||equipment?.company_id||user?.company_id||masterRecord?.company_id||(table==="settings"?String(id).split("::")[0]:null)||(table==="companies"?id:null)||(!isAdmin()?currentUser?.company_id:null);
    const department=entry?.department||equipment?.department||user?.department||masterRecord?.department||(table==="settings"?String(id).split("::")[1]||null:null)||(!isAdmin()?currentUser?.department:null);
    db.audit_events.unshift({id:localId(),audit_ref:nextReadableReference("AT"),occurred_at:new Date().toISOString(),timestamp:new Date().toISOString(),actor_id:(actor||currentUser)?.id||null,actor_name:(actor||currentUser)?.full_name||"Système",action,action_type:action,table_name:table,record_id:id,company_id:companyId,department,operation_id:entry?.operation_code||(table==="entries"?id:null),summary,old_value:snapshotForAudit(oldValue),new_value:snapshotForAudit(newValue),reason});const saved=saveDB();if(saved)queueAuditHashChain();return saved;
  }
  function auditHashPayload(event){const copy={...event};delete copy.hash;delete copy.previous_hash;return JSON.stringify(snapshotForAudit(copy));}
  async function sha256Text(value){const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));return [...new Uint8Array(digest)].map(byte=>byte.toString(16).padStart(2,"0")).join("");}
  async function rebuildAuditHashChain(){if(typeof crypto==="undefined"||!crypto.subtle?.digest)return false;const ordered=[...(db.audit_events||[])].sort((a,b)=>new Date(a.timestamp||a.occurred_at)-new Date(b.timestamp||b.occurred_at)||String(a.id).localeCompare(String(b.id)));let previous="GENESIS";for(const event of ordered){event.previous_hash=previous;event.hash=await sha256Text(previous+"|"+auditHashPayload(event));previous=event.hash;}saveDB();return true;}
  function queueAuditHashChain(){auditHashQueue=auditHashQueue.then(()=>rebuildAuditHashChain()).catch(error=>{console.error("Audit hash chain error",error);return false;});return auditHashQueue;}
  async function verifyAuditIntegrity(){await auditHashQueue;if(typeof crypto==="undefined"||!crypto.subtle?.digest){toast("WebCrypto indisponible : intégrité non vérifiable dans ce navigateur.");return false;}const ordered=[...(db.audit_events||[])].sort((a,b)=>new Date(a.timestamp||a.occurred_at)-new Date(b.timestamp||b.occurred_at)||String(a.id).localeCompare(String(b.id)));let previous="GENESIS";for(const event of ordered){if(event.previous_hash!==previous){toast("ALERTE : rupture de chaîne d’audit détectée au niveau "+(event.audit_ref||event.id)+".");return false;}const expected=await sha256Text(previous+"|"+auditHashPayload(event));if(event.hash!==expected){toast("ALERTE : empreinte d’audit invalide pour "+(event.audit_ref||event.id)+".");return false;}previous=event.hash;}toast("Vérification terminée : chaîne SHA-256 cohérente pour "+ordered.length+" événement(s). Cette vérification détecte les altérations mais ne rend pas l’audit inviolable.");return true;}
  window.verifyAuditIntegrity=verifyAuditIntegrity;
  function hideWorkspaceViews(){
    // Certains hôtes historiques (notamment le portail intermédiaire) ne sont plus
    // présents dans le DOM depuis la simplification de la navigation QUALEXA.
    // Résoudre chaque élément explicitement évite tout accès à classList sur null.
    for(const id of ["landingView","loginView","appView","coreAdminView","qualexaModuleRouteHost"]){
      const view=$(id);
      if(view) view.classList.add("hidden");
    }
    document.querySelectorAll("#deviWorkspace,#inspectWorkspace,#riskiWorkspace,#qaAcademyWorkspace,#networkWorkspace").forEach(node=>{
      if(node?.parentNode){node.replaceChildren();node.remove();}
    });
  }
  function showLanding(){
    hideWorkspaceViews();
    const landing=$("landingView"),login=$("loginView");
    if(landing) landing.classList.remove("hidden");
    if(login) login.classList.add("hidden");
    document.body?.classList.remove("qx-login-open");
  }
  function showLogin(msg=""){
    window.dispatchEvent(new CustomEvent("qualexa:authenticated-home",{detail:{authenticated:false}}));
    $("landingView")?.classList.remove("hidden");
    $("appView")?.classList.add("hidden");
    $("qualexaModuleRouteHost")?.classList.add("hidden");
    $("loginView")?.classList.remove("hidden");$("loginMessage").textContent=msg;
    document.body.classList.add("qx-login-open");
    window.setTimeout(()=>$("loginEmail")?.focus(),120);
  }
  // Après authentification, conserver la page d’accueil et afficher le sélecteur global Q-APP.
  // L’utilisateur choisit explicitement l’application à ouvrir depuis la barre supérieure.
  function showModuleHub(){
    document.body.classList.remove("qx-login-open");
    $("loginView")?.classList.add("hidden");
    $("landingView")?.classList.remove("hidden");
    $("appView")?.classList.add("hidden");
    $("coreAdminView")?.classList.add("hidden");
    $("qualexaModuleRouteHost")?.classList.add("hidden");
    window.dispatchEvent(new CustomEvent("qualexa:authenticated-home",{detail:{authenticated:true}}));
    window.scrollTo({top:0,behavior:"smooth"});
  }
  function showApp(){hideWorkspaceViews();$("appView")?.classList.remove("hidden");}
  // Ouvre Q-LOGBOOK même si un composant secondaire échoue pendant son rafraîchissement.
  // L'erreur est journalisée et signalée sans bloquer l'accès à l'espace principal.
  function enterElogbook(){
    if(!currentUser){showLogin("Connecte-toi pour accéder aux modules.");return;}
    if(currentMode==="server"){toast("Q-LOGBOOK n’est pas encore raccordé à la session Neon. Son espace local est bloqué pour protéger les données de l’entreprise.");return;}
    showApp();
    try{
      setUserHeader();
      page("dashboard");
      refreshAll();
    }catch(error){
      console.error("Initialisation partielle de Q-LOGBOOK :",error);
      toast("Q-LOGBOOK est ouvert, mais certains éléments n'ont pas pu être actualisés. Recharge la page si nécessaire.");
    }
  }
  // Point d’entrée Q-LOGBOOK exposé au sélecteur global QUALEXA.
  window.enterElogbook = enterElogbook;
  // Barre latérale Q-LOGBOOK : un seul état de réduction, porté par #appView.
  function setSidebarCollapsed(collapsed,{persist=true}={}){
    const app=$("appView"),button=$("sidebarPinToggle");
    if(!app||!button)return;
    const isMobile=window.matchMedia("(max-width: 650px)").matches;
    const state=Boolean(collapsed)&&!isMobile;
    app.classList.toggle("sidebar-collapsed",state);
    button.setAttribute("aria-pressed",String(state));
    button.setAttribute("aria-label",state?"Déployer la barre latérale":"Réduire la barre latérale");
    button.title=state?"Déployer la barre latérale":"Réduire la barre latérale";
    const icon=button.querySelector("span");if(icon)icon.textContent=state?"›":"‹";
    if(persist){try{localStorage.setItem("qualexa_qlogbook_sidebar_collapsed",state?"1":"0");}catch(error){console.warn("[Q-LOGBOOK] Préférence de barre latérale non mémorisée.",error);}}
  }
  document.addEventListener("click",event=>{
    const toggle=event.target.closest("#sidebarPinToggle");
    if(!toggle)return;
    event.preventDefault();
    const app=$("appView");
    setSidebarCollapsed(!app?.classList.contains("sidebar-collapsed"));
  });
  window.addEventListener("resize",()=>{
    const app=$("appView");if(app&&window.matchMedia("(max-width: 650px)").matches)setSidebarCollapsed(false,{persist:false});
  });
  try{setSidebarCollapsed(localStorage.getItem("qualexa_qlogbook_sidebar_collapsed")==="1",{persist:false});}catch(error){setSidebarCollapsed(false,{persist:false});}

  function page(name){ if(isCollaborator()&&(name==="equipment"||name==="audit")){toast("Cet onglet n’est pas accessible au niveau Collaborateur.");return;} if(name==="settings"&&!canManageUsers()){toast(`Diagnostic accès — mode: ${currentMode||"inconnu"} ; rôle: ${currentUser?.role||"absent"} ; admin reconnu: ${isAdmin()} ; modérateur reconnu: ${isModerator()}.`);return;} if(name==="export"&&!(isAdmin()||currentUser?.role==="structure_verifier"||isQA())){toast("Accès réservé aux rôles habilités.");return;} const target=$(name+"Page");$all(".page").forEach(p=>p.classList.add("hidden"));target.classList.remove("hidden");target.classList.remove("page-enter");void target.offsetWidth;target.classList.add("page-enter");$all(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===name&&(!b.dataset.registerNav||b.dataset.registerNav===window.activeBusinessRegisterTab)));const activeRegister=name==="entries"?(db.registers||[]).find(r=>r.id===window.activeBusinessRegisterTab):null;$("pageTitle").textContent=name==="entries"?(activeRegister?.name||"Registre principal"):({dashboard:"Vue générale",equipment:"Équipements",audit:"Audit trail",products:"Produits",export:"Exports & rapports",settings:"Paramètres Q-Logbook"})[name];}
  
  function initDraggableDialogs(){document.querySelectorAll("dialog").forEach(dialog=>{const header=dialog.querySelector(".dialog-head");if(!header||header.dataset.dragReady)return;header.dataset.dragReady="1";header.style.cursor="move";let dragging=false,dx=0,dy=0;header.addEventListener("pointerdown",event=>{if(event.target.closest("button,input,select,textarea,a"))return;const rect=dialog.getBoundingClientRect();dialog.style.position="fixed";dialog.style.margin="0";dialog.style.left=rect.left+"px";dialog.style.top=rect.top+"px";dialog.style.transform="none";dx=event.clientX-rect.left;dy=event.clientY-rect.top;dragging=true;header.setPointerCapture(event.pointerId);});header.addEventListener("pointermove",event=>{if(!dragging)return;const maxLeft=Math.max(0,window.innerWidth-dialog.offsetWidth),maxTop=Math.max(0,window.innerHeight-dialog.offsetHeight);dialog.style.left=Math.min(maxLeft,Math.max(0,event.clientX-dx))+"px";dialog.style.top=Math.min(maxTop,Math.max(0,event.clientY-dy))+"px";});const stop=()=>{dragging=false;};header.addEventListener("pointerup",stop);header.addEventListener("pointercancel",stop);});}
  function openConsultingModal(){ $("consultingModal").classList.remove("hidden");document.body.classList.add("consulting-modal-open");$("consultingMessage").textContent="";setTimeout(()=>$("consultingForm").querySelector('input[name="lastName"]').focus(),40); }
  function closeConsultingModal(){ $("consultingModal").classList.add("hidden");document.body.classList.remove("consulting-modal-open"); }
  async function submitConsultingRequest(e){
 e.preventDefault();const form=$("consultingForm"),button=form.querySelector('[type="submit"]'),message=$("consultingMessage"),data=Object.fromEntries(new FormData(form).entries());data.consent=form.elements.consent.checked;button.disabled=true;message.textContent="Enregistrement local…";message.className="";
 try{const queue=JSON.parse(localStorage.getItem("qualexa_consulting_requests")||"[]");queue.push({...data,created_at:new Date().toISOString()});localStorage.setItem("qualexa_consulting_requests",JSON.stringify(queue));form.reset();message.textContent="Demande enregistrée sur ce navigateur uniquement. Aucun envoi serveur en mode Local.";message.className="success";}
 catch(error){message.textContent="Impossible d’enregistrer la demande localement.";message.className="error";}
 finally{button.disabled=false;}
}

