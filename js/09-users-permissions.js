/* Comptes, rôles, entreprises et habilitations. */

// Rôles, habilitations, comptes utilisateurs, entreprises et paramètres associés.
// Les fonctions suivantes définissent le périmètre d’accès appliqué par l’interface locale.
  const permissionService = typeof window.QUALEXA_PERMISSION_SERVICE?.createPermissionService === "function"
    ? window.QUALEXA_PERMISSION_SERVICE.createPermissionService({
        getDatabase: () => db,
        getCurrentUser: () => currentUser,
        getMode: () => currentMode
      })
    : null;
  const organizationService = typeof window.QUALEXA_ORGANIZATION_SERVICE?.createOrganizationService === "function"
    ? window.QUALEXA_ORGANIZATION_SERVICE.createOrganizationService({
        getDatabase: () => db,
        createId: localId,
        nextReadableReference: prefix => window.nextReadableReference(prefix),
        departments: DEPARTMENTS
      })
    : null;
  const hasRole = (target, role) => Array.isArray(target?.roles) ? target.roles.includes(role) : target?.role === role;
  const isAdmin = () => permissionService ? permissionService.isAdmin() : hasRole(currentUser,"global_admin") || (currentMode === "local" && currentUser?.id === "local-admin");
  const isQA = () => permissionService ? permissionService.isQA() : hasRole(currentUser,"quality_assurance");
  const isVerifier = () => permissionService ? permissionService.isVerifier() : hasRole(currentUser,"structure_verifier");
  const isModerator = () => permissionService ? permissionService.isModerator() : hasRole(currentUser,"structure_moderator");
  const companyName = id => permissionService ? permissionService.companyName(id) : id === "*" ? "Toutes les entreprises" : (db.companies.find(company => company.id === id)?.name || "Entreprise par défaut");
  const sameCompany = object => permissionService ? permissionService.sameCompany(object) : isAdmin() || object?.company_id === currentUser?.company_id;
  const canManageUsers = () => permissionService ? permissionService.canManageUsers() : isAdmin() || isModerator();
  const canManageScopedUser = target => permissionService ? permissionService.canManageScopedUser(target) : isAdmin() || (isModerator() && target.company_id === currentUser.company_id && !["global_admin", "structure_moderator"].some(role => (Array.isArray(target.roles)?target.roles:[target.role]).includes(role)));
  const cleaningDays = (companyId, department) => permissionService ? permissionService.cleaningDays(companyId, department) : (() => { const config = db.settings.company_structure?.[companyId + "::" + department] || {}; const value = Number(config.cleaning_max_days || 0); return Number.isFinite(value) && value > 0 ? value : 0; })();
function migrateEntryStructureIds(){
  if(Number(db.schema_version||0)>=4)return false;
  db.structures=Array.isArray(db.structures)?db.structures:[];
  const ensureStructure=(companyId,department)=>{if(!companyId||!department)return null;let structure=db.structures.find(item=>item.company_id===companyId&&item.name===department);if(!structure){structure={id:companyId+"::"+department,company_id:companyId,name:department,active:true,legacy_migrated:true};db.structures.push(structure);}return structure.id;};
  for(const equipment of db.equipment||[]){if(!equipment.company_id){const company=db.companies.find(item=>item.name===equipment.company||item.company_ref===equipment.company);if(company)equipment.company_id=company.id;}if(!equipment.structure_id)equipment.structure_id=ensureStructure(equipment.company_id,equipment.department);}
  for(const entry of db.entries||[]){const linked=entry.equipment_id?db.equipment.find(item=>item.id===entry.equipment_id&&(!entry.company_id||item.company_id===entry.company_id)):db.equipment.find(item=>item.company_id===entry.company_id&&item.code===entry.equipment_code);if(!entry.company_id&&linked)entry.company_id=linked.company_id;if(!entry.department&&linked)entry.department=linked.department;if(!entry.structure_id)entry.structure_id=linked?.structure_id||ensureStructure(entry.company_id,entry.department);}
  for(const event of db.operation_events||[]){if(event.structure_id)continue;const operation=db.entries.find(entry=>entry.id===event.operation_id);if(operation)event.structure_id=operation.structure_id||ensureStructure(operation.company_id,operation.department);}
  for(const register of db.registers||[]){if(!register.structure_id)register.structure_id=ensureStructure(register.company_id,register.department);}
  db.schema_version=4;
  audit("MIGRATE_STRUCTURE_IDS","database","v4","Migration des identifiants de structure appliquée aux équipements, opérations, registres et événements.",{schema_version:3},{schema_version:4},"Migration locale idempotente");
  return true;
}
// Expose la migration au runtime classique Q-LOGBOOK, qui l’appelle depuis un autre fichier.
if (typeof window !== "undefined") window.migrateEntryStructureIds = migrateEntryStructureIds;
  function equipmentEntryMatches(entry,equipment){return !!entry&&!!equipment&&entry.company_id===equipment.company_id&&(entry.equipment_id?entry.equipment_id===equipment.id:entry.equipment_code===equipment.code);}
  function getCleaningState(equipment){
    if(!equipment)return {state:"Inconnu",daysRemaining:null,lotsRemaining:null,expired:false,baseline:null,maxDays:0,maxLots:0,latest:null};
    const cfg=db.settings.company_structure?.[equipment.company_id+"::"+equipment.department]||{};
    const maxDays=Math.max(0,Number(cfg.cleaning_max_days)||0);
    const maxLots=Math.max(0,Number(cfg.cleaning_max_lots)||0);
    const cleanings=db.entries.filter(entry=>!entry.deleted&&equipmentEntryMatches(entry,equipment)&&entry.type==="Nettoyage équipement"&&entry.cleaning_subtype==="major"&&(entry.status==="Opération vérifiée AQ"||entry.status==="Vérifié AQ"));
    cleanings.sort((a,b)=>new Date(b.operation_end_at||b.performed_at)-new Date(a.operation_end_at||a.performed_at));
    const latest=cleanings[0];
    // Le suivi de validité ne démarre qu'après un nettoyage majeur déclaré et vérifié AQ.
    if(!latest)return {state:"Non suivi",daysRemaining:null,lotsRemaining:null,expired:false,baseline:null,latest:null,maxDays,maxLots};
    const baselineValue=latest.operation_end_at||latest.performed_at||null;
    if(!baselineValue)return {state:"Non suivi",daysRemaining:null,lotsRemaining:null,expired:false,baseline:null,latest,maxDays,maxLots};
    const baseline=new Date(baselineValue);
    const elapsed=Math.max(0,(Date.now()-baseline.getTime())/86400000);
    let expiry=null;
    if(maxDays>0){
      const calculatedExpiry=new Date(baseline);
      calculatedExpiry.setDate(calculatedExpiry.getDate()+maxDays);
      const configuredExpiry=equipment.clean_valid_until?new Date(equipment.clean_valid_until):calculatedExpiry;
      expiry=Number.isNaN(+configuredExpiry)?calculatedExpiry:new Date(Math.min(+configuredExpiry,+calculatedExpiry));
    }
    const daysRemaining=maxDays>0?Math.max(0,(expiry.getTime()-Date.now())/86400000):null;
    const batches=new Set(db.entries.filter(entry=>!entry.deleted&&equipmentEntryMatches(entry,equipment)&&["Fabrication","Conditionnement"].includes(entry.type)&&entry.batch&&entry.realization_signed_at&&entry.status!=="Annulé"&&new Date(entry.performed_at||entry.created_at)>baseline).map(entry=>String(entry.batch).trim().toLocaleLowerCase("fr")).filter(Boolean));
    const lotsRemaining=maxLots>0?Math.max(0,maxLots-batches.size):null;
    const expired=(maxDays>0&&daysRemaining<=0)||(maxLots>0&&lotsRemaining<=0);
    const state=expired?"Nettoyage requis":((daysRemaining!==null&&daysRemaining<=1)||(lotsRemaining!==null&&lotsRemaining<=2)?"À échéance":"Conforme");
    return {state,daysRemaining,lotsRemaining,expired,baseline,latest,maxDays,maxLots};
  }
  function recomputeEquipmentCleanState(equipment){
    if(!equipment)return null;
    const previous=equipment.cleaning_status||"";
    const state=getCleaningState(equipment);
    if(!state.latest||!state.baseline)return {previous,state};
    equipment.cleaning_status=state.expired?"Sale":state.state==="Conforme"?"Propre":state.state;
    if(state.expired&&!["En maintenance","Hors service","En attente de qualification"].includes(equipment.status)&&equipment.status!=="Sale"){equipment.cleaning_status_applied=true;equipment.status="Sale";}
    else if(!state.expired&&equipment.status==="Sale"&&equipment.cleaning_status_applied){equipment.status="Propre";equipment.cleaning_status_applied=false;}
    return {previous,state};
  }
  const isCollaborator = () => permissionService ? permissionService.isCollaborator() : hasRole(currentUser,"collaborator");
  const qaCanAccessStructure = (structureId, department, companyId) => permissionService
    ? permissionService.qaCanAccessStructure(structureId, department, companyId)
    : (() => {
        if (!isQA() || companyId !== currentUser?.company_id) return false;
        // Un compte AQ sans liste explicite n’obtient que sa structure d’affectation.
        const allowed = Array.isArray(currentUser.authorized_structure_ids)
          ? currentUser.authorized_structure_ids
          : (currentUser.structure_id ? [currentUser.structure_id] : []);
        const structure = (db.structures || []).find(item => item.company_id === companyId && (item.id === structureId || item.name === department));
        return !!structure && allowed.includes(structure.id);
      })();
  const canSeeDepartment = (department, companyId = null, structureId = null) => permissionService
    ? permissionService.canSeeDepartment(department, companyId, structureId)
    : (() => {
        if (isAdmin()) return true;
        if (!sameCompany({ company_id: companyId })) return false;
        if (isModerator()) return true;
        if (isQA()) return qaCanAccessStructure(structureId, department, companyId);
        const userStructure = String(currentUser?.structure_id || "").trim(), targetStructure = String(structureId || "").trim();
        if (userStructure && targetStructure) return userStructure === targetStructure;
        return String(currentUser?.department || "").trim() === String(department || "").trim();
      })();
  // Vérifie le site associé au compte, en résolvant aussi le site de l’équipement lié.
  const canSeeSite = record => {
    const assignedSite=String(currentUser?.site_id||"").trim();
    if(isAdmin()||!assignedSite)return true;
    const linked=record?.equipment||(record?.equipment_id?db.equipment.find(item=>item.id===record.equipment_id):db.equipment.find(item=>item.company_id===record?.company_id&&item.code===record?.equipment_code));
    const recordSite=String(record?.site_id||linked?.site_id||"").trim();
    return !!recordSite&&recordSite===assignedSite;
  };
  const canSeeEquipment = equipment => permissionService
    ? permissionService.canSeeEquipment(equipment)
    : !!equipment && !equipment.deleted && (isAdmin() || (sameCompany(equipment) && canSeeSite(equipment) && (isModerator() || (isQA()
      ? qaCanAccessStructure(equipment.structure_id, equipment.department, equipment.company_id)
      : (currentUser?.structure_id && equipment.structure_id
        ? currentUser.structure_id === equipment.structure_id
        : String(currentUser?.department || "").trim() === String(equipment.department || "").trim())))));
  const canSeeEntry = entry => permissionService
    ? permissionService.canSeeEntry(entry)
    : !!entry && !entry.deleted && sameCompany(entry) && canSeeSite(entry) && canSeeDepartment(entry.department || entry.equipment?.department, entry.company_id, entry.structure_id || entry.equipment?.structure_id);
  // Pont de lecture strict : la visibilité Q-Logbook reste décidée par CORE.
  if (typeof window.QUALEXA_ELOGBOOK_DEVI_FACTORY?.createElogbookDeviBridge === "function") {
    window.QUALEXA_ELOGBOOK_DEVI = window.QUALEXA_ELOGBOOK_DEVI_FACTORY.createElogbookDeviBridge({
      getDatabase: () => db,
      getCurrentUser: () => currentUser,
      canSeeEntry
    });
  }
  // Vérifie les invariants de l'étape Structure avant de déléguer le contrôle de périmètre à CORE.
  const canVerifyStructure = entry => {
    if(!entry||entry.status!=="En attente de vérification structure"||entry.workflow_stage!=="structure_verification"||
      !entry.realization_signed_at||entry.verified_at||entry.realization_signed_by_id===currentUser.id)return false;
    return permissionService
      ? permissionService.canVerifyStructure(entry)
      : hasRole(currentUser,"structure_verifier") && sameCompany(entry) && currentUser.company_id === entry.company_id &&
        ((currentUser.structure_id && entry.structure_id) ? currentUser.structure_id === entry.structure_id : currentUser.department === entry.department);
  };
  // Construit une liste unique et lisible des rôles attribués à un compte, sans les concaténer dans la cellule du tableau.
  function getUserRoleLabels(target){
    const roles=[...new Set(Array.isArray(target.roles)&&target.roles.length?target.roles:[target.role||"collaborator"])];
    return roles.map(role=>({
      global_admin:"Administrateur global",
      collaborator:`Collaborateur – ${target.department||"Structure non définie"} – ${companyName(target.company_id)}`,
      structure_verifier:`Vérificateur – ${target.department||"Structure non définie"} – ${companyName(target.company_id)}`,
      structure_moderator:`Modérateur entreprise – ${companyName(target.company_id)}`,
      quality_assurance:"Assurance qualité – Vérificateur AQ",
      devi_investigator:"Collaborateur – Investigateur (DEVI)",
      devi_lead_investigator:"Collaborateur – Investigateur principal (DEVI)"
    }[role]||role));
  }


  // Affiche ou masque les rôles détaillés du compte sans encombrer la liste des utilisateurs.
  function toggleUserRoles(button){const details=button.nextElementSibling;if(!details)return;const opening=details.classList.contains("hidden");details.classList.toggle("hidden",!opening);button.setAttribute("aria-expanded",String(opening));button.firstChild.textContent=opening?"Masquer les rôles ":"Voir les rôles ";}
  function renderUsers(){if(!canManageUsers())return;const structuresPanel=$("companyStructuresAdminPanel");if(structuresPanel)structuresPanel.classList.toggle("hidden",!isAdmin());const usersTable=$("usersTable");if(!usersTable)return;updateDangerZoneAvailability();updateDangerControls();
  const companyFilter=$("usersCompanyFilter"),structureFilter=$("usersStructureFilter");
  if(companyFilter&&isAdmin()){const old=companyFilter.value;companyFilter.innerHTML='<option value="">Toutes les entreprises</option>'+db.companies.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("");if([...companyFilter.options].some(o=>o.value===old))companyFilter.value=old;}
  if(structureFilter&&isAdmin()){const old=structureFilter.value,co=companyFilter?.value||"";const structures=(db.structures||[]).filter(s=>!co||s.company_id===co);structureFilter.innerHTML='<option value="">Toutes les structures</option>'+structures.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.name)+'</option>').join("");if([...structureFilter.options].some(o=>o.value===old))structureFilter.value=old;}
  const visibleUsers=(db.users||[]).filter(u=>u.deleted!==true&&!u.deleted_at);const base=isAdmin()?visibleUsers:visibleUsers.filter(u=>u.company_id===currentUser.company_id&&!hasRole(u,"global_admin"));
  const scoped=base.filter(u=>(!companyFilter?.value||u.company_id===companyFilter.value)&&(!structureFilter?.value||u.structure_id===structureFilter.value));
    usersTable.innerHTML=table(["Nom","E-mail professionnel","Réf. compte","Identifiant de connexion","Entreprise","Structure","Rôle","Statut","Actions"],scoped.map(u=>{const locked=u.login_locked_until&&new Date(u.login_locked_until)>new Date();const status=u.active===false?badge("Désactivé"):locked?badge("Bloqué temporairement"):badge("Actif");return [esc(u.full_name),esc(u.professional_email||u.email||"—"),esc(u.user_ref||"—"),esc(u.username),esc(companyName(u.company_id)),esc(u.department||"—"),`<div class="user-role-cell"><button type="button" class="user-roles-toggle" data-toggle-user-roles aria-expanded="false">Voir les rôles <span>(${getUserRoleLabels(u).length})</span></button><div class="user-roles-details hidden">${getUserRoleLabels(u).map(label=>`<span class="user-role-chip">${esc(label)}</span>`).join("")}</div></div>`,status,(hasRole(u,"global_admin")||u.id===currentUser?.id)?"Compte protégé":(canManageScopedUser(u)?`<button class="action-btn" data-edituser="${u.id}">Modifier</button><button class="action-btn ${u.active===false?"":"danger-btn"}" data-toggleactivation="${u.id}">${u.active===false?"Réactiver":"Désactiver"}</button>${locked?`<button class="action-btn" data-unlockuser="${u.id}">Débloquer</button>`:""}${isAdmin()?`<button class="action-btn danger-btn" data-deleteuser="${u.id}">Supprimer</button>`:""}`:"")];}));$all("[data-edituser]").forEach(b=>b.onclick=()=>openUserDialog(b.dataset.edituser));$all("[data-toggleactivation]").forEach(b=>b.onclick=()=>toggleUserActivation(b.dataset.toggleactivation));$all("[data-unlockuser]").forEach(b=>b.onclick=()=>unlockUser(b.dataset.unlockuser));$all("[data-deleteuser]").forEach(b=>b.onclick=()=>deleteUserAccount(b.dataset.deleteuser));$all("[data-toggle-user-roles]").forEach(b=>b.onclick=()=>toggleUserRoles(b));if(isAdmin()&&$("companiesTable"))$("companiesTable").innerHTML=table(["Entreprise","Identifiant","Structures"],db.companies.map(c=>[esc(c.name),esc(c.company_ref||c.company_identifier||c.id),esc((db.structures||[]).filter(s=>s.company_id===c.id&&s.active!==false).map(s=>s.name).join(", "))]));else if($("companiesTable"))$("companiesTable").innerHTML="";renderStructures();refreshSettingsEditor();}
  function toggleUserActivation(id){if(!canManageUsers())return;const user=db.users.find(x=>x.id===id);if(!user||hasRole(user,"global_admin")||!canManageScopedUser(user))return;const next=user.active===false;if(!confirm((next?"Réactiver":"Désactiver")+" le compte "+user.username+" ?"))return;const old={active:user.active};user.active=next;if(next){user.login_failed_attempts=0;user.login_locked_until=null;}audit(next?"REACTIVATE_USER":"DEACTIVATE_USER","users",id,"Compte "+user.username+(next?" réactivé.":" désactivé."),old,{active:user.active},"Gestion du compte par administrateur/modérateur");saveDB();refreshAll();toast(next?"Compte réactivé.":"Compte désactivé.");}
  function deleteUserAccount(id){
    if(!isAdmin()){toast("Suppression réservée à l’administrateur global.");return;}
    const user=(db.users||[]).find(item=>item.id===id);
    if(!user||user.deleted===true||user.deleted_at||hasRole(user,"global_admin")||user.id===currentUser?.id){toast("Ce compte ne peut pas être supprimé.");return;}
    // Confirmation renforcée : motif obligatoire puis maintien continu du bouton HOLD.
    let dialog=document.getElementById("qxHoldDeleteDialog");
    if(!dialog){
      dialog=document.createElement("dialog");dialog.id="qxHoldDeleteDialog";dialog.className="qx-hold-delete-dialog";
      dialog.innerHTML='<form method="dialog" class="qx-hold-delete-card"><button type="submit" class="qx-hold-delete-close" aria-label="Fermer">×</button><span class="qx-hold-delete-kicker">ACTION IRRÉVERSIBLE</span><h2>Supprimer ce compte ?</h2><p class="qx-hold-delete-user"></p><label for="qxHoldDeleteReason">Motif de suppression <span>*</span></label><textarea id="qxHoldDeleteReason" rows="3" required maxlength="500" placeholder="Indiquez la raison de cette suppression…"></textarea><p class="qx-hold-delete-help">Maintenez le bouton pendant 2 secondes sans relâcher pour confirmer.</p><button type="button" class="qx-hold-delete-button" disabled><span class="qx-hold-delete-progress"></span><span class="qx-hold-delete-label">MAINTENIR POUR CONFIRMER</span></button><small class="qx-hold-delete-cancel-note">Relâchez à tout moment pour annuler la confirmation.</small></form>';
      document.body.append(dialog);
    }
    const form=dialog.querySelector("form"),name=dialog.querySelector(".qx-hold-delete-user"),reasonField=dialog.querySelector("#qxHoldDeleteReason"),hold=dialog.querySelector(".qx-hold-delete-button"),progress=dialog.querySelector(".qx-hold-delete-progress"),label=dialog.querySelector(".qx-hold-delete-label");
    name.textContent=(user.full_name||user.username)+" · "+user.username;
    reasonField.value="";hold.disabled=true;hold.style.setProperty("--hold-progress","0%");
    let startedAt=0,timer=null,completed=false,pointerId=null;
    const reset=()=>{startedAt=0;pointerId=null;if(timer)clearInterval(timer);timer=null;hold.classList.remove("is-holding");hold.style.setProperty("--hold-progress","0%");label.textContent="MAINTENIR POUR CONFIRMER";};
    const close=()=>{reset();if(dialog.open)dialog.close();};
    const commit=()=>{
      if(completed)return;completed=true;reset();dialog.close();
      const now=new Date().toISOString(),before={id:user.id,username:user.username,active:user.active,roles:user.roles||[user.role]};
      user.deleted=true;user.deleted_at=now;user.deleted_by=currentUser.id;user.deletion_reason=reasonField.value.trim();user.active=false;user.login_failed_attempts=0;user.login_locked_until=null;
      audit("DELETE_USER","users",user.id,"Suppression logique du compte "+user.username+".",before,{deleted:true,deleted_at:now,deleted_by:currentUser.id,deletion_reason:user.deletion_reason,active:false},"Suppression réservée à l’administrateur global. Les références historiques sont conservées.");
      saveDB();refreshAll();toast("Compte supprimé. Les historiques et les traces d’audit sont conservés.");
    };
    const begin=event=>{
      if(hold.disabled||completed)return;
      if(event?.button!==undefined&&event.button!==0)return;
      event?.preventDefault();reset();startedAt=Date.now();pointerId=event?.pointerId??null;hold.classList.add("is-holding");label.textContent="MAINTENEZ…";
      timer=setInterval(()=>{const ratio=Math.min(1,(Date.now()-startedAt)/2000);hold.style.setProperty("--hold-progress",(ratio*100)+"%");if(ratio>=1)commit();},25);
    };
    const end=()=>{if(startedAt&&!completed){reset();label.textContent="RELÂCHÉ — RÉESSAYEZ";}};
    reasonField.oninput=()=>{hold.disabled=!reasonField.value.trim();if(!reasonField.value.trim())reset();};
    hold.onpointerdown=begin;hold.onpointerup=end;hold.onpointerleave=end;hold.onpointercancel=end;
    hold.onkeydown=event=>{if(event.key===" "||event.key==="Enter"){event.preventDefault();if(!startedAt)begin(event);}};
    hold.onkeyup=event=>{if(event.key===" "||event.key==="Enter"){event.preventDefault();end();}};
    hold.onclick=event=>event.preventDefault();
    dialog.onclose=()=>reset();
    dialog.oncancel=()=>reset();
    dialog.showModal();reasonField.focus();
  }
  function unlockUser(id){if(!canManageUsers())return;const user=db.users.find(x=>x.id===id);if(!user||!canManageScopedUser(user))return;const old={login_failed_attempts:user.login_failed_attempts||0,login_locked_until:user.login_locked_until||null};user.login_failed_attempts=0;user.login_locked_until=null;audit("UNLOCK_USER","users",id,"Verrouillage temporaire levé pour "+user.username,old,{login_failed_attempts:0,login_locked_until:null},"Déblocage par administrateur/modérateur");saveDB();refreshAll();toast("Verrouillage temporaire levé.");}
  async function addCompany(){
    if(!isAdmin())return;
    const name=$("newCompanyName").value.trim();
    if(!organizationService){
      if(!name){toast("Saisir le nom de l’entreprise.");return;}
      if(db.companies.some(c=>String(c.name||"").trim().toLowerCase()===name.toLowerCase())){toast("Cette entreprise existe déjà.");return;}
      const id=localId(),company={id,name,company_ref:window.nextReadableReference("CO")};db.companies.push(company);
      const structures=DEPARTMENTS.map((department,index)=>({id:id+"-"+(index+1),structure_ref:window.nextReadableReference("STR"),company_id:id,name:department,active:true}));
      db.structures=[...(db.structures||[]),...structures];db.settings=db.settings||{cleaning_validity_days:7,company_structure:{}};
      db.settings.company_structure=db.settings.company_structure||{};
      for(const department of DEPARTMENTS)db.settings.company_structure[id+"::"+department]={cleaning_validity_days:7,cleaning_max_days:7,cleaning_max_lots:0};
    }else{
      const result=organizationService.createCompany(name);
      if(!result.ok){toast(result.reason==="name_required"?"Saisir le nom de l’entreprise.":"Cette entreprise existe déjà.");return;}
    }
    const company=db.companies[db.companies.length-1];
    audit("CREATE","companies",company.id,"Création de l’entreprise "+name+" et de ses structures par défaut.",null,{name,structures:DEPARTMENTS});
    saveDB();$("newCompanyName").value="";fillOptions();renderUsers();refreshSettingsEditor();
    if(typeof fillRegisterConfiguration==="function")fillRegisterConfiguration();
    if(typeof renderBusinessRegisters==="function")renderBusinessRegisters();
    toast("Entreprise et structures par défaut enregistrées localement.");
  }
  function renderStructures(){
    const selector=$("structureCompany"),host=$("structuresTable");if(!selector||!host||!isAdmin())return;
    const choices=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id),previous=selector.value;
    selector.innerHTML=choices.map(c=>'<option value="'+esc(c.id)+'">'+esc(c.name)+'</option>').join("");
    selector.value=isModerator()?currentUser.company_id:(choices.some(c=>c.id===previous)?previous:(choices[0]?.id||""));
    selector.disabled=isModerator();
    const companyId=selector.value,items=(db.structures||[]).filter(s=>s.company_id===companyId);
    host.innerHTML=table(["Structure","Référence","Statut","Action"],items.map(s=>[esc(s.name),esc(s.structure_ref||"—"),s.active===false?badge("Désactivée"):badge("Active"),'<button class="action-btn" data-toggle-structure="'+esc(s.id)+'">'+(s.active===false?"Activer":"Désactiver")+'</button>']));
    $all("[data-toggle-structure]").forEach(b=>b.onclick=()=>toggleStructure(b.dataset.toggleStructure));
  }
  function addStructure(){
    if(!isAdmin()){toast("La gestion des structures est réservée à l’administrateur global.");return;}
    const companyId=$("structureCompany")?.value,name=$("newStructureName")?.value.trim();
    if(!organizationService){
      if(!companyId||!name){toast("Sélectionne une entreprise et saisis le nom de la structure.");return;}
      if(isModerator()&&companyId!==currentUser.company_id){toast("Tu peux uniquement gérer les structures de ton entreprise.");return;}
      if((db.structures||[]).some(s=>s.company_id===companyId&&String(s.name).trim().toLowerCase()===name.toLowerCase())){toast("Cette structure existe déjà dans l’entreprise.");return;}
      const structure={id:localId(),structure_ref:window.nextReadableReference("STR"),company_id:companyId,name,active:true,created_at:new Date().toISOString()};
      db.structures=db.structures||[];db.structures.push(structure);db.settings.company_structure=db.settings.company_structure||{};
      db.settings.company_structure[companyId+"::"+name]={cleaning_validity_days:7,cleaning_max_days:7,cleaning_max_lots:0};
    }else{
      const result=organizationService.createStructure({companyId,name,isManager:canManageUsers(),isModerator:isModerator(),currentCompanyId:currentUser?.company_id});
      if(!result.ok){
        const messages={required_fields:"Sélectionne une entreprise et saisis le nom de la structure.",company_not_found:"Entreprise introuvable. Actualise la liste des entreprises.",company_scope:"Tu peux uniquement gérer les structures de ton entreprise.",duplicate_structure:"Cette structure existe déjà dans l’entreprise.",forbidden:"Action non autorisée."};
        toast(messages[result.reason]||"Impossible de créer la structure.");return;
      }
    }
    const structure=db.structures[db.structures.length-1];
    audit("CREATE_STRUCTURE","structures",structure.id,"Création de la structure "+name+" – "+companyName(companyId),null,structure);
    saveDB();$("newStructureName").value="";renderStructures();renderUsers();refreshSettingsEditor();fillOptions();
    toast("Structure créée pour "+companyName(companyId)+".");
  }
  function toggleStructure(id){
    if(!isAdmin()){toast("La gestion des structures est réservée à l’administrateur global.");return;}
    let structure, nextActive;
    if(!organizationService){
      structure=(db.structures||[]).find(s=>s.id===id);if(!structure)return;
      if(isModerator()&&structure.company_id!==currentUser.company_id){toast("Tu peux uniquement gérer les structures de ton entreprise.");return;}
      nextActive=structure.active===false;
      if(!nextActive){
        const hasUsers=db.users.some(u=>u.structure_id===id&&u.active!==false),hasEquipment=db.equipment.some(e=>e.structure_id===id),hasEntries=db.entries.some(e=>e.structure_id===id);
        if(hasUsers||hasEquipment||hasEntries){toast("Impossible de désactiver cette structure : des comptes, équipements ou opérations y sont encore associés.");return;}
      }
      structure.active=nextActive;
    }else{
      const result=organizationService.toggleStructure(id,{isManager:canManageUsers(),isModerator:isModerator(),currentCompanyId:currentUser?.company_id});
      if(!result.ok){
        const messages={not_found:"Structure introuvable.",company_scope:"Tu peux uniquement gérer les structures de ton entreprise.",structure_in_use:"Impossible de désactiver cette structure : des comptes, équipements ou opérations y sont encore associés.",forbidden:"Action non autorisée."};
        toast(messages[result.reason]||"Impossible de modifier la structure.");return;
      }
      structure=result.structure;nextActive=result.active;
    }
    audit(nextActive?"ACTIVATE_STRUCTURE":"DEACTIVATE_STRUCTURE","structures",id,(nextActive?"Activation":"Désactivation")+" de la structure "+structure.name+".",{active:!nextActive},{active:nextActive});
    saveDB();renderStructures();renderUsers();refreshSettingsEditor();fillOptions();
    toast(nextActive?"Structure activée.":"Structure désactivée.");
  }
  function refreshSettingsEditor(){if(!$("settingsCompany"))return;const previousCompany=$("settingsCompany").value,previousDepartment=$("settingsDepartment").value;const choices=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);$("settingsCompany").innerHTML=choices.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");if(choices.some(c=>c.id===previousCompany))$("settingsCompany").value=previousCompany;if(isModerator())$("settingsCompany").disabled=true;else $("settingsCompany").disabled=false;const selectedCompany=$("settingsCompany").value;const deps=(db.structures||[]).filter(s=>s.company_id===selectedCompany&&s.active!==false).map(s=>s.name);$("settingsDepartment").innerHTML=deps.map(d=>`<option>${esc(d)}</option>`).join("");if(deps.includes(previousDepartment))$("settingsDepartment").value=previousDepartment;$("settingsDepartment").disabled=false;const key=`${$("settingsCompany").value}::${$("settingsDepartment").value}`;const cfg=db.settings.company_structure?.[key]||{};$("cleaningMaxDays").value=cfg.cleaning_max_days>0?cfg.cleaning_max_days:(cfg.cleaning_validity_days??7);$("cleaningMaxLots").value=db.settings.company_structure?.[key]?.cleaning_max_lots??0;$("lateEntryThresholdMinutes").value=Number(cfg.late_entry_threshold_minutes??60);}

// DEV ONLY : la zone de danger est visible uniquement pour l’administrateur en mode développement.
// Avant le passage en production, réévaluer explicitement les actions et leur exposition.
function updateDangerZoneAvailability(){
  const zone=document.querySelector('[data-dev-only="true"]');
  if(!zone)return;
  zone.classList.toggle("hidden",!(typeof DEV_MODE!=="undefined"&&DEV_MODE===true&&isAdmin()));
}
function updateDangerControls(){
    const action=$("dangerAction").value,needsEquipment=action==="entries_equipment";
    $("dangerEquipmentField").classList.toggle("hidden",!needsEquipment);
    const selectedEquipment=$("dangerEquipmentSelect").value;$("dangerEquipmentSelect").innerHTML='<option value="">Sélectionner un équipement…</option>'+db.equipment.slice().sort((a,b)=>a.code.localeCompare(b.code,"fr")).map(eq=>`<option value="${esc(eq.id)}">${esc(eq.code)} – ${esc(eq.name)} (${esc(eq.department)})</option>`).join("");if(db.equipment.some(eq=>eq.id===selectedEquipment))$("dangerEquipmentSelect").value=selectedEquipment;
    const descriptions={entries_all:"Supprime toutes les opérations et leurs registres. Les équipements, les comptes, les paramètres et l’historique d’audit sont conservés.",entries_equipment:"Supprime uniquement les opérations associées à l’équipement sélectionné. L’équipement et les comptes sont conservés.",equipment_all:"Supprime tous les équipements ainsi que toutes les opérations associées. Les comptes utilisateurs et l’historique d’audit sont conservés.",all_data:"Réinitialise les équipements, les opérations, les comptes utilisateurs non système et l’historique d’audit. Le compte administrateur initial est conservé pour permettre une nouvelle connexion."};
    $("dangerDescription").textContent=descriptions[action]||"Choisis une action pour afficher son périmètre.";
    $("executeDangerAction").disabled=!action||(needsEquipment&&!$("dangerEquipmentSelect").value);
  }
  function executeDangerAction(){
    // DEV ONLY: aucune action de la zone de danger ne doit être exécutée hors développement.
    // Lors du passage en production, réévaluer les actions autorisées avant de désactiver DEV_MODE.
    if(typeof DEV_MODE==="undefined"||DEV_MODE!==true){toast("La zone de danger est désactivée hors mode développement.");return;}
    if(!isAdmin()){toast("Action réservée à l’administrateur.");return;}
    const action=$("dangerAction").value,eqId=$("dangerEquipmentSelect").value,equipment=db.equipment.find(item=>item.id===eqId);
    if(!action||(action==="entries_equipment"&&!equipment)){toast("Sélectionne une action et, si nécessaire, un équipement.");return;}
    const config={entries_all:{phrase:"SUPPRIMER TOUS LES REGISTRES",label:"tous les registres"},entries_equipment:{phrase:equipment?"SUPPRIMER REGISTRE "+equipment.code:"",label:equipment?"les registres de "+equipment.code:""},equipment_all:{phrase:"SUPPRIMER ÉQUIPEMENTS ET REGISTRES",label:"tous les équipements et leurs registres"},all_data:{phrase:"REINITIALISER E-LOGBOOK",label:"toutes les données applicatives"}}[action];if(!config)return;
    const typed=prompt("ATTENTION : "+config.label+".\n\nPour confirmer, saisissez exactement :\n"+config.phrase);if(typed!==config.phrase){if(typed!==null)toast("Confirmation incorrecte. Aucune donnée n’a été modifiée.");return;}
    const reason=String(prompt("Motif obligatoire de cette suppression logique :")||"").trim();if(!reason){toast("Le motif est obligatoire. Aucune donnée n’a été modifiée.");return;}
    const password=prompt("Mot de passe administrateur pour confirmer :");if(password===null||String(currentUser.password||"")!==String(password)){audit("FAILED_DANGER_ACTION","application",action,"Échec de confirmation mot de passe pour une action de suppression.",null,{action},"Mot de passe absent ou incorrect");toast("Mot de passe incorrect. Aucune donnée n’a été modifiée.");return;}
    const now=new Date().toISOString(),actor=currentUser.id;let removedEntries=0,removedEquipment=0;
    const markEntry=entry=>{if(entry.deleted)return false;entry.deleted=true;entry.deleted_at=now;entry.deleted_by=actor;entry.deletion_reason=reason;return true;};
    const markEquipment=item=>{if(item.deleted)return false;item.deleted=true;item.deleted_at=now;item.deleted_by=actor;item.deletion_reason=reason;return true;};
    if(action==="entries_all"){for(const entry of db.entries)if(markEntry(entry))removedEntries++;}
    else if(action==="entries_equipment"){for(const entry of db.entries)if(equipmentEntryMatches(entry,equipment)&&markEntry(entry))removedEntries++;}
    else if(action==="equipment_all"){for(const entry of db.entries)if(markEntry(entry))removedEntries++;for(const item of db.equipment)if(markEquipment(item))removedEquipment++;}
    else if(action==="all_data"){const backup=getArchive();download("backup_dev_avant_reinitialisation_"+now.replace(/[:.]/g,"-")+".json",JSON.stringify(backup,null,2),"application/json");audit("DEV_BACKUP_BEFORE_RESET","archive","local","Backup complet avant réinitialisation DEV.",null,{schema_version:backup.schema_version,reason},"Backup téléchargé avant action DEV_MODE");for(const entry of db.entries)if(markEntry(entry))removedEntries++;for(const item of db.equipment)if(markEquipment(item))removedEquipment++;for(const user of db.users)if(user.role!=="global_admin"&&user.active!==false){user.active=false;user.deactivated_at=now;user.deactivation_reason=reason;}}
    audit("DANGER_LOGICAL_DELETE","application",action,"Suppression logique : "+removedEntries+" opération(s), "+removedEquipment+" équipement(s). Motif : "+reason,null,{action,entries:removedEntries,equipment:removedEquipment,reason},"Suppression logique demandée par administrateur");
    saveDB();refreshAll();$("dangerAction").value="";updateDangerControls();toast("Suppression logique effectuée : "+removedEntries+" opération(s) et "+removedEquipment+" équipement(s). Les historiques et compteurs sont conservés.");
  }
function openUserDialog(id){if(!canManageUsers())return;const form=$("userForm");form.reset();const user=id?db.users.find(u=>u.id===id):null;if(user&&!canManageScopedUser(user)){toast("Compte hors de votre périmètre d’administration.");return;}const companyChoices=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);$("userCompany").innerHTML=companyChoices.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");const companyId=user?.company_id||currentUser.company_id||companyChoices[0]?.id;form.elements.company_id.value=companyId||"";const structures=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=structures.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");form.elements.department.value=user?.department||currentUser.department||structures[0]?.name||"";if(form.elements.site_id)form.elements.site_id.value=user?.site_id||"";$("userDialogTitle").textContent=user?"Modifier un compte":"Créer un compte";form.elements.id.value=user?.id||"";form.elements.full_name.value=user?.full_name||"";form.elements.professional_email.value=user?.professional_email||user?.email||"";form.elements.username.value=user?.username||"";form.elements.password.value="";form.elements.password.required=!user;form.elements.password.minLength=12;const assignedRoles=Array.isArray(user?.roles)&&user.roles.length?user.roles:[user?.role||"collaborator"];
  for(const checkbox of form.querySelectorAll('input[name="roles"]')){checkbox.checked=assignedRoles.includes(checkbox.value);checkbox.disabled=isModerator()&&checkbox.value==="structure_moderator";}form.elements.active.value=String(user?.active!==false);refreshRoleOptions();if(user)refreshRoleOptions();const moduleField=$("userModulePermissionsField");if(moduleField){moduleField.classList.toggle("hidden",!isAdmin());const assigned=Array.isArray(user?.module_permissions)?user.module_permissions:["elogbook:access"];for(const checkbox of form.querySelectorAll('input[name="module_permissions"]'))checkbox.checked=assigned.includes(checkbox.value);}if(assignedRoles.includes("quality_assurance")){const ids=Array.isArray(user.authorized_structure_ids)?user.authorized_structure_ids:(user.structure_id?[user.structure_id]:[]);for(const checkbox of $("userQAStructures").querySelectorAll("input[name=\"authorized_structure_ids\"]"))checkbox.checked=ids.includes(checkbox.value);}form.elements.username.readOnly=!!user;const moderator=isModerator();$("userCompany").disabled=moderator;$("userDepartment").disabled=false;$("userActiveField").classList.toggle("hidden",moderator);if(moderator){for(const checkbox of form.querySelectorAll('input[name="roles"]'))if(checkbox.value==="structure_moderator")checkbox.disabled=true;}$("userDialog").showModal();}
function refreshRoleOptions(){
  const field=$("userQAStructuresField"),host=$("userQAStructures"),company=$("userCompany");
  if(!field||!host||!company)return;
  const visible=Array.from(document.querySelectorAll('input[name="roles"]:checked')).some(input=>input.value==="quality_assurance");field.classList.toggle("hidden",!visible);
  if(!visible)return;
  const previous=new Set(Array.from(host.querySelectorAll('input[name="authorized_structure_ids"]:checked')).map(input=>input.value));
  const structures=(db.structures||[]).filter(s=>s.company_id===company.value&&s.active!==false).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
  host.innerHTML=structures.map(s=>'<label class="qa-structure-option"><input type="checkbox" name="authorized_structure_ids" value="'+esc(s.id)+'" '+(previous.has(s.id)?'checked':'')+'><span>'+esc(s.name)+'</span></label>').join("")||'<p class="muted">Aucune structure active dans cette entreprise.</p>';
}
  async function saveUser(e){e.preventDefault();if(!canManageUsers())return;const d=Object.fromEntries(new FormData(e.target).entries()),id=d.id,username=d.username.trim().toLowerCase(),existing=id?db.users.find(u=>u.id===id):null,qaStructureIds=Array.from(e.target.querySelectorAll('input[name="authorized_structure_ids"]:checked')).map(o=>o.value),modulePermissionIds=Array.from(e.target.querySelectorAll('input[name="module_permissions"]:checked')).map(o=>o.value),modulePermissions=isAdmin()?modulePermissionIds:(Array.isArray(existing?.module_permissions)?existing.module_permissions:["elogbook:access"]);if(existing&&!canManageScopedUser(existing)){toast("Compte hors de votre périmètre.");return;}if(!id&&db.users.some(u=>u.username.toLowerCase()===username)){toast("Cet identifiant existe déjà.");return;}if(!existing&&d.password.length<12){toast("Le mot de passe doit contenir au moins 12 caractères.");return;}if(existing&&d.password&&d.password.length<12){toast("Le nouveau mot de passe doit contenir au moins 12 caractères.");return;}const selectedRoles=Array.from(e.target.querySelectorAll('input[name="roles"]:checked')).map(input=>input.value),roles=[...new Set(selectedRoles)],role=roles[0]||"",companyId=isModerator()?currentUser.company_id:d.company_id,department=d.department;if(!roles.length){toast("Sélectionne au moins un rôle.");return;}if(roles.includes("global_admin")&&!isAdmin()){toast("Seul l’administrateur global peut attribuer le rôle administrateur global.");return;}if(isModerator()&&roles.some(r=>!["collaborator","structure_verifier","quality_assurance","devi_investigator","devi_lead_investigator"].includes(r))){toast("Le modérateur entreprise peut attribuer uniquement les rôles Collaborateur, Vérificateur, AQ et Investigateur DEVI.");return;}let structure=db.structures.find(s=>s.company_id===companyId&&s.name===department&&s.active!==false);if(roles.includes("quality_assurance")&&qaStructureIds.length)structure=db.structures.find(s=>s.id===qaStructureIds[0]&&s.company_id===companyId&&s.active!==false);if(!structure){toast("Structure introuvable dans cette entreprise.");return;}if(isModerator()&&(roles.some(r=>!["collaborator","structure_verifier","quality_assurance","devi_investigator","devi_lead_investigator"].includes(r))||companyId!==currentUser.company_id)){toast("Le modérateur entreprise peut gérer les collaborateurs, vérificateurs, comptes AQ et investigateurs DEVI de son entreprise uniquement.");return;}if(roles.includes("structure_moderator")&&!isAdmin()){toast("Seul l’administrateur global peut attribuer le rôle de modérateur entreprise.");return;}let assignedStructure=structure,authorizedIds=[];if(roles.includes("quality_assurance")){authorizedIds=qaStructureIds.filter(sid=>db.structures.some(s=>s.id===sid&&s.company_id===companyId&&s.active!==false));if(!authorizedIds.length||authorizedIds.length!==qaStructureIds.length){toast("Sélectionne au moins une structure autorisée dans l’entreprise choisie.");return;}assignedStructure=db.structures.find(s=>s.id===authorizedIds[0]);}const payload={id:existing?.id||localId(),user_ref:existing?.user_ref||window.nextReadableReference("USR"),full_name:d.full_name.trim(),professional_email:String(d.professional_email||"").trim(),username:existing?.username||username,role,company_id:companyId,structure_id:assignedStructure.id,department:assignedStructure.name,site_id:String(d.site_id||"").trim()||null,active:isModerator()?existing?.active!==false:d.active==="true",roles, module_permissions:modulePermissions};if(roles.includes("quality_assurance"))payload.authorized_structure_ids=authorizedIds;else delete payload.authorized_structure_ids;if(d.password)payload.password=d.password;if(existing){const oldUser={...existing};delete oldUser.password;delete oldUser.password_hash;Object.assign(existing,payload);audit("UPDATE_USER","users",existing.id,`Modification du compte ${existing.username}.`,oldUser,{...payload,password_changed:!!d.password});}else{db.users.push(payload);audit("CREATE_USER","users",payload.id,`Création du compte ${payload.username}.`,null,{...payload,password:undefined});}saveDB();$("userDialog").close();refreshAll();toast(existing?"Compte modifié localement.":"Compte créé localement.");}
// DEV ONLY : branchements de la zone de danger. À réévaluer avant tout passage en production.
bindElement("dangerAction","change",updateDangerControls);
bindElement("dangerEquipmentSelect","change",updateDangerControls);
bindElement("executeDangerAction","click",executeDangerAction);

// Démarrage après le chargement du noyau et de l'authentification.
init();


// Administration CORE : l'identité, les comptes, les entreprises et les structures
// sont accessibles depuis le portail QUALEXA, indépendamment de l'espace Q-Logbook.
function openCoreAdmin(){
  if(!canManageUsers()){
    toast("Accès réservé aux administrateurs globaux et modérateurs entreprise.");
    return false;
  }
  $("landingView")?.classList.add("hidden");
  $("loginView")?.classList.add("hidden");
  $("moduleView")?.classList.add("hidden");
  $("appView")?.classList.add("hidden");
  const workspace=$("coreAdminView");
  if(!workspace)return false;
  workspace.classList.remove("hidden");
  const usersPage=$("usersPage");
  // Une seule section CORE est affichée à la fois ; les onglets applicatifs partagent ce routeur.
  document.querySelectorAll("[data-core-admin-section]").forEach(section=>{
    section.classList.toggle("hidden",section.id!=="usersPage");
  });
  document.querySelectorAll("[data-core-local-tab]").forEach(button=>{
    button.classList.toggle("active",button.dataset.coreLocalTab==="usersPage");
    if(!button.dataset.coreLocalTabBound){
      button.dataset.coreLocalTabBound="1";
      button.addEventListener("click",()=>{
        const target=button.dataset.coreLocalTab;
        const destination=$(target);
        if(!destination)return;
        document.querySelectorAll("[data-core-admin-section]").forEach(section=>{
          section.classList.toggle("hidden",section!==destination);
        });
        document.querySelectorAll("[data-core-local-tab]").forEach(item=>item.classList.toggle("active",item===button));
        if(target==="settingsPage") refreshSettingsEditor();
        if(target==="settingsPage"||target==="dangerZonePage"){
          updateDangerZoneAvailability();
          updateDangerControls();
        }
      });
    }
  });
  $("coreAdminUserName").textContent=currentUser?.full_name||currentUser?.username||"Administrateur";
  renderUsers();
  refreshSettingsEditor();
  return true;
}
window.QUALEXA_CORE_ADMIN=Object.freeze({open:openCoreAdmin});


// Pont de contexte temporaire du runtime local de développement.
// Il alimente l'interface CORE ; toute opération réelle doit rester autorisée côté serveur.
if (typeof window !== "undefined") {
  window.QUALEXA_CORE_CONTEXT = () => ({
    user: currentUser ? { ...currentUser, roles: Array.isArray(currentUser.roles) ? [...currentUser.roles] : [currentUser.role].filter(Boolean) } : null,
    mode: currentMode,
    source: "legacy-local-development"
  });
}
