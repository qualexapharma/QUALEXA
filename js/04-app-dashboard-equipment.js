/* ============================================================
 * E-Logbook GMP — Initialisation, tableau de bord, équipements et registre principal.
 * Version 9.4 — organisation du code sans changement fonctionnel.
 * ============================================================ */

  function init(){
    // Le mode actif est choisi sur l’écran de connexion ; les sessions Cloud restent gérées par l’API.
    setInterval(()=>{if(currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}},60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}});
    bindElement("loginForm","submit",login);bindElement("openElogbookBtn","click",enterElogbook);bindElement("moduleLogoutBtn","click",logout);bindElement("consultingForm","submit",submitConsultingRequest);$all("[data-open-consulting]").forEach(b=>b.addEventListener("click",openConsultingModal));$all("[data-close-consulting]").forEach(b=>b.addEventListener("click",closeConsultingModal));bindElement("consultingModal","click",e=>{if(e.target===$("consultingModal"))closeConsultingModal();});$("logoutBtn").onclick=logout;$all("[data-open-login]").forEach(b=>b.addEventListener("click",()=>showLogin()));$all("[data-back-landing]").forEach(b=>b.addEventListener("click",showLanding));initLandingPreferences();
    $all(".nav-btn").forEach(b=>b.onclick=()=>page(b.dataset.page));$all("[data-goto]").forEach(b=>b.onclick=()=>page(b.dataset.goto));$all("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
    $("addEquipmentBtn").onclick=()=>openEquipmentDialog();$("addEntryBtn").onclick=openEntryDialog;$("addUserBtn").onclick=()=>openUserDialog();
    bindElement("importEquipmentCsvBtn","click",()=> $("equipmentCsvFile").click());
    bindElement("importEntryCsvBtn","click",()=> $("entryCsvFile").click());
    bindElement("equipmentCsvFile","change",e=>handleCsvFile(e,"equipment"));
    bindElement("entryCsvFile","change",e=>handleCsvFile(e,"entries"));
    bindElement("downloadEquipmentCsvTemplate","click",()=>downloadCsvTemplate("equipment"));
    bindElement("downloadEntryCsvTemplate","click",()=>downloadCsvTemplate("entries"));
    bindElement("closeCsvImport","click",closeCsvImport);bindElement("cancelCsvImport","click",closeCsvImport);
    bindElement("confirmCsvImport","click",confirmCsvImport);
    bindElement("equipmentForm","submit",saveEquipment);bindElement("equipmentCompanySelect","change",()=>populateEquipmentStructureOptions($("equipmentCompanySelect").value,""));bindElement("entryForm","submit",saveEntry);bindElement("signatureForm","submit",submitSignature);bindElement("cancelForm","submit",submitCancellation);bindElement("userForm","submit",saveUser);bindElement("reviewForm","submit",submitReview);bindElement("lateEntryCheckbox","change",toggleLateEntryFields);
    bindElement("equipmentSearch","input",renderEquipment);["equipmentCompanyFilter","equipmentDeptFilter","equipmentStatusFilter"].forEach(id=>$(id).addEventListener("change",renderEquipment));
    ["entryCompanyFilter","entryDeptFilter","entryStatusFilter","entryTypeFilter"].forEach(id=>$(id).addEventListener("change",renderEntries));
    bindElement("addEntrySearchCriterion","click",addSearchCriterion);
    bindElement("entryAdvancedSearch","input",renderEntries);
    bindElement("entryAdvancedSearch","change",renderEntries);
    bindElement("entryAdvancedSearch","click",e=>{const b=e.target.closest("[data-remove-criterion]");if(b){b.closest(".search-row").remove();refreshCriterionRemoveButtons();renderEntries();}});
    bindElement("entryEquipment","change",()=>{syncEntryDepartment();refreshPreviousProductPreview();});bindElement("entryType","change",()=>{syncCleaningType();refreshPreviousProductPreview();});bindElement("entryPerformedAt","change",refreshPreviousProductPreview);bindElement("entryPerformedAt","change",updateOperationEndFromDuration);bindElement("entryDurationValue","input",updateOperationEndFromDuration);bindElement("entryDurationUnit","change",updateOperationEndFromDuration);bindElement("entryOperationCompleted","change",toggleOperationCompletionFields);bindElement("finishOperationForm","submit",submitFinishOperation);bindElement("changePreviousProduct","change",togglePreviousProductOverride);bindElement("userRoleSelect","change",refreshRoleOptions);bindElement("usersCompanyFilter","change",()=>renderUsers());bindElement("usersStructureFilter","change",()=>renderUsers());bindElement("userDepartment","change",refreshRoleOptions);bindElement("userCompany","change",()=>{const companyId=$("userCompany").value,items=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=items.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");refreshRoleOptions();});bindElement("settingsCompany","change",refreshSettingsEditor);bindElement("settingsDepartment","change",refreshSettingsEditor);bindElement("addCompanyBtn","click",addCompany);
    if($("refreshAudit"))$("refreshAudit").onclick=renderAudit;["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter"].forEach(id=>bindElement(id,"change",renderAudit));bindElement("auditSearch","input",renderAudit);bindElement("resetAuditFilters","click",()=>{["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter","auditSearch"].forEach(id=>{const el=$(id);if(el)el.value="";});renderAudit();});$("exportJsonBtn").onclick=exportJson;$("exportCsvBtn").onclick=exportCsv;
    bindElement("archiveFileInput","change",importLocalFile);
    bindElement("dangerAction","change",updateDangerControls);bindElement("dangerEquipmentSelect","change",updateDangerControls);bindElement("executeDangerAction","click",executeDangerAction);
    bindElement("entryEquipment","change",syncMeasuredValueField);bindElement("saveCleaningValidityBtn","click",saveCleaningValiditySetting);initDraggableDialogs();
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
  function setUserHeader(){ $("userName").textContent=currentUser.full_name;$("userRole").textContent=roleLabel(currentUser);$("userInitials").textContent=currentUser.full_name.slice(0,1).toUpperCase();$("connectionLabel").textContent=currentMode==="local"?"LOCAL · Navigateur":"CLOUD · Neon";$all(".admin-only").forEach(b=>b.classList.toggle("hidden",!isAdmin()));$all(".moderator-or-admin").forEach(b=>b.classList.toggle("hidden",!canManageUsers()));$all(".export-access").forEach(b=>b.classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isQA())));$all('.nav-btn[data-page="equipment"],.nav-btn[data-page="audit"]').forEach(b=>b.classList.toggle("hidden",isCollaborator()));$("addEquipmentBtn").classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isModerator()));$("addEntryBtn").classList.toggle("hidden",currentUser.role==="viewer"||(isQA()&&!visibleEquipment().length)); }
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
    const processEquipment=eq.filter(x=>{const cfg=db.settings.company_structure?.[x.company_id+"::"+x.department]||{};return x.equipment_type==="process"&&(Number(cfg.cleaning_max_days||0)>0||Number(cfg.cleaning_max_lots||0)>0);});
        $("processCleaningMonitor").innerHTML=table(["Équipement","Dernier nettoyage majeur validé","Temps restant","Lots restants","État"],processEquipment.map(x=>{
          const clean=db.entries.filter(e=>e.equipment_id===x.id&&e.type==="Nettoyage équipement"&&e.cleaning_subtype==="major"&&(e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ")).sort((a,b)=>new Date(b.operation_end_at||b.performed_at)-new Date(a.operation_end_at||a.performed_at))[0];
          const cfg=db.settings.company_structure?.[x.company_id+"::"+x.department]||{},baseline=new Date(clean?.operation_end_at||clean?.performed_at||x.cleaning_tracking_started_at||x.created_at||Date.now()),days=Number(cfg.cleaning_max_days||0),maxLots=Number(cfg.cleaning_max_lots||0);
          const elapsed=Math.max(0,(Date.now()-baseline.getTime())/86400000),daysLeft=days>0?Math.max(0,days-elapsed):null;
          const batches=new Set(db.entries.filter(e=>e.equipment_id===x.id&&["Fabrication","Conditionnement"].includes(e.type)&&e.batch&&e.realization_signed_at&&e.status!=="Annulé"&&!e.deleted&&new Date(e.performed_at||e.created_at)>baseline).map(e=>String(e.batch).trim().toLocaleLowerCase("fr")).filter(Boolean));
          const lotsLeft=maxLots>0?Math.max(0,maxLots-batches.size):null,expired=(days>0&&daysLeft<=0)||(maxLots>0&&lotsLeft<=0);
          const state=expired?"Nettoyage requis":((daysLeft!==null&&daysLeft<=1)||(lotsLeft!==null&&lotsLeft<=2)?"À échéance":"Conforme");
          return [esc(x.code+" – "+x.name),clean?fmt(clean.operation_end_at||clean.performed_at):"Aucun nettoyage majeur validé",esc(daysLeft===null?"Non activé":daysLeft.toFixed(1)+" jour(s)"),esc(lotsLeft===null?"Non activé":lotsLeft+" lot(s)"),badge(state)];
        }));
    const statusEquipment=eq.filter(x=>["Sale","En maintenance"].includes(x.status));$("equipmentStatusList").innerHTML=table(["Équipement","Structure","Statut","Fin validité nettoyage"],statusEquipment.map(x=>[esc(x.code+" – "+x.name),esc(x.department),badge(x.status),esc(x.clean_valid_until?fmt(x.clean_valid_until):"—")]));
    $("recentEntries").innerHTML=table(["Identification de l’opération","Date","Nom de l’équipement","Codification","Type","Produit","Lot","Réalisateur","Statut"],en.slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,8).map(e=>[esc(e.operation_code||"—"),datePart(e.operation_start_at||e.performed_at)+" "+timePart(e.operation_start_at||e.performed_at),esc(e.equipment_name||"—"),esc(e.equipment_code||"—"),esc(e.type),esc(e.product||"—"),esc(e.batch||"—"),esc(e.realizer_name||"—"),badge(e.status)]));
  }
  function populateEquipmentStructureOptions(companyId,selectedDepartment=""){
    const select=$("equipmentDepartmentSelect");if(!select)return;
    let structures=(db.structures||[]).filter(s=>s.company_id===companyId&&s.active!==false);
    if(!isAdmin()&&!isQA()&&!isModerator()&&currentUser?.structure_id)structures=structures.filter(s=>s.id===currentUser.structure_id);
    if(isQA())structures=structures.filter(s=>qaCanAccessStructure(s.id,s.name,companyId));
    select.innerHTML=structures.map(s=>`<option value="${esc(s.name)}" data-structure-id="${esc(s.id)}">${esc(s.name)}</option>`).join("");
    const preferred=structures.find(s=>s.name===selectedDepartment)||(!isAdmin()?structures.find(s=>s.id===currentUser?.structure_id):null)||structures[0];
    if(preferred)select.value=preferred.name;
    else select.innerHTML='<option value="">Aucune structure active disponible</option>';
  }
  function renderEntryOperationTypes(structureName,preferred=""){
    const select=$("entryType");if(!select)return;
    const domains=operationDomainsForStructure(structureName||"");
    select.innerHTML=domains.map(domain=>'<optgroup label="'+esc(domain.name)+'">'+domain.types.map(type=>'<option value="'+esc(type.name)+'">'+esc(type.name)+'</option>').join("")+'</optgroup>').join("");
    const available=domains.flatMap(domain=>domain.types.map(type=>type.name));
    if(preferred&&available.includes(preferred))select.value=preferred;
    else if(available.length)select.value=available[0];
    else select.innerHTML='<option value="">Aucun type d’opération configuré pour cette structure</option>';
  }
  function fillOptions(){
    const eq=visibleEquipment();
    const previousEquipment=$("entryEquipment").value;
    $("entryEquipment").innerHTML=eq.map(e=>`<option value="${esc(e.id)}">${esc(e.code)} – ${esc(e.name)} (${esc(e.department)})</option>`).join("");
    if(eq.some(e=>e.id===previousEquipment))$("entryEquipment").value=previousEquipment;
    const selectedType=$("entryType").value;
    renderEntryOperationTypes(eq.find(e=>e.id===$("entryEquipment").value)?.department||eq[0]?.department||currentUser.department,selectedType);
    $("entryTypeFilter").innerHTML='<option value="">Tous les types</option>'+TYPES.map(t=>`<option>${esc(t)}</option>`).join("");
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
      const finishDeclaration=db.entries.find(x=>x.parent_entry_id===e.id&&x.declaration_kind==="operation_end"&&!x.deleted);
      if(e.operation_completed===false&&!finishDeclaration&&e.status!=="Annulé"&&currentUser.role==="collaborator"&&canSeeEntry(e))actions.push(`<button class="action-btn primary" data-finish-operation="${e.id}">Déclarer la fin de l’opération</button>`);
      if(!e.realization_signed_at&&e.status!=="Annulé"&&currentUser.role==="collaborator"&&canSeeEntry(e))actions.push(`<button class="action-btn" data-realize="${e.id}">Signer réalisation</button>`);
      if(canVerifyStructure(e))actions.push(`<button class="action-btn primary" data-verify="${e.id}">Vérifier</button>`);
      if(e.verified_at&&!e.verified_by_qa_at&&e.status!=="Annulé"&&isQA()&&e.verified_by_id!==currentUser.id)actions.push(`<button class="action-btn" data-verifyqa="${e.id}">Vérification AQ</button>`);
      if(((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ")||(currentUser.role==="structure_verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"))&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-reject="${e.id}">Refuser / retourner</button>`);
      if(e.status==="Retourné pour correction"&&(e.created_by_id===currentUser.id||currentUser.role==="structure_verifier"&&canSeeDepartment(e.department,e.company_id)))actions.push(`<button class="action-btn" data-correct="${e.id}">Corriger</button>`);
      if(isQA()&&e.status!=="Annulé")actions.push(`<button class="action-btn danger-btn" data-cancel="${e.id}">Annuler</button>`);
      if(e.attachment)actions.push(`<button class="action-btn" data-attachment="${e.id}">Pièce jointe</button>`);
      actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);
      if(e.deleted){actions.length=0;actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);}else if(isAdmin())actions.push(`<button class="action-btn danger-btn" data-deleteentry="${e.id}">Supprimer</button>`);
      return {id:e.id,operation_code:e.operation_code||"—",company:companyName(e.company_id),declaration_date:datePart(e.declaration_at||e.system_entered_at),declaration_time:timePart(e.declaration_at||e.system_entered_at),start_date:datePart(e.operation_start_at||e.performed_at),start_time:timePart(e.operation_start_at||e.performed_at),end_date:datePart(finishDeclaration?.operation_end_at||e.operation_end_at)|| (e.operation_completed===false?"En cours":"—"),end_time:timePart(finishDeclaration?.operation_end_at||e.operation_end_at)|| (e.operation_completed===false?"En cours":"—"),duration:finishDeclaration?.operation_duration_minutes!=null?`${Math.floor(finishDeclaration.operation_duration_minutes/60)} h ${finishDeclaration.operation_duration_minutes%60} min`:e.operation_duration_minutes!=null?`${Math.floor(e.operation_duration_minutes/60)} h ${e.operation_duration_minutes%60} min`:"—",equipment_name:e.equipment_name||"—",equipment_code:e.equipment_code||"—",department:e.department||"—",type:e.type||"—",cleaning_subtype:e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—",previous_product:e.previous_product||"—",previous_batch:e.previous_batch||"—",product:e.product||"—",batch:e.batch||"—",realizer_name:e.realizer_name||"—",status:e.status||"—",cancellation_reason:e.cancellation_reason||"—",actions:actions.join(" ")};
    });
    const columns=[
      {key:"operation_code",label:"Identification opération"},{key:"company",label:"Entreprise"},
      {key:"declaration_date",label:"Date déclaration"},{key:"declaration_time",label:"Heure déclaration"},
      {key:"start_date",label:"Date début"},{key:"start_time",label:"Heure début"},
      {key:"end_date",label:"Date fin"},{key:"end_time",label:"Heure fin"},{key:"duration",label:"Durée"},
      {key:"equipment_name",label:"Nom de l’équipement"},{key:"equipment_code",label:"Codification équipement"},
      {key:"department",label:"Structure"},{key:"type",label:"Type de registre"},{key:"cleaning_subtype",label:"Nature du nettoyage"},
      {key:"previous_product",label:"Produit précédent"},{key:"previous_batch",label:"N° lot produit précédent"},{key:"product",label:"Produit"},{key:"batch",label:"N° de lot"},{key:"realizer_name",label:"Réalisateur"},
      {key:"status",label:"Statut",render:r=>badge(r.status)},{key:"cancellation_reason",label:"Motif annulation"},{key:"actions",label:"Actions",render:r=>r.actions}
    ];
    $("entriesTable").innerHTML=keyedTable(columns,records,"register-table");
    $all("[data-finish-operation]").forEach(b=>b.onclick=()=>openFinishOperationDialog(b.dataset.finishOperation));
    $all("[data-realize]").forEach(b=>b.onclick=()=>openSignature(b.dataset.realize,"realize"));
    $all("[data-verify]").forEach(b=>b.onclick=()=>openSignature(b.dataset.verify,"verify"));
    $all("[data-verifyqa]").forEach(b=>b.onclick=()=>openSignature(b.dataset.verifyqa,"verifyqa"));
    $all("[data-reject]").forEach(b=>b.onclick=()=>openReviewDialog(b.dataset.reject,"reject"));
    $all("[data-correct]").forEach(b=>b.onclick=()=>openReviewDialog(b.dataset.correct,"correct"));
    $all("[data-cancel]").forEach(b=>b.onclick=()=>openCancelDialog(b.dataset.cancel));
    $all("[data-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.detail));$all("[data-deleteentry]").forEach(b=>b.onclick=()=>logicallyDeleteEntry(b.dataset.deleteentry));
    $all("[data-attachment]").forEach(b=>b.onclick=()=>downloadAttachment(b.dataset.attachment));
  }