/* Initialisation, tableau de bord, équipements et registre principal. */

  // Applique et mémorise le thème visuel de l'espace Q-LOGBOOK sans modifier les préférences du portail public.
  function applyAppTheme(theme){
    const selected=theme==="light"?"light":"dark";
    const app=$("appView");
    if(!app)return;
    app.dataset.theme=selected;
    const button=$("appThemeToggle");
    if(button){
      const next=selected==="dark"?"light":"dark";
      button.setAttribute("aria-label",next==="light"?"Basculer en mode clair":"Basculer en mode sombre");
      button.title=next==="light"?"Basculer en mode clair":"Basculer en mode sombre";
      button.innerHTML=next==="light"?'<span aria-hidden="true">☼</span><span class="qx-theme-toggle-label">MODE CLAIR</span>':'<span aria-hidden="true">☾</span><span class="qx-theme-toggle-label">MODE SOMBRE</span>';
    }
  }
  // Initialise le thème sauvegardé et relie le bouton de bascule clair/sombre de l'application.
  function initAppTheme(){
    let saved="dark";
    try{saved=localStorage.getItem("qlogbook-app-theme")||"dark";}catch(error){}
    applyAppTheme(saved);
    bindElement("appThemeToggle","click",()=>{
      const next=$("appView").dataset.theme==="dark"?"light":"dark";
      applyAppTheme(next);
      try{localStorage.setItem("qlogbook-app-theme",next);}catch(error){}
    });
  }

  function init(){
    // Restaure le dernier mode d’affichage du registre choisi sur ce navigateur.
    try{const savedRegisterMode=localStorage.getItem("qlogbook-register-display-mode");if(savedRegisterMode&&$("registerDisplayMode"))$("registerDisplayMode").value=savedRegisterMode;}catch(error){}
    setInterval(()=>{if(currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}},60000);
    document.addEventListener("visibilitychange",()=>{if(!document.hidden&&currentUser&&synchronizeExpiredCleaningStatuses()){renderDashboard();renderEquipment();}});
    bindElement("loginForm","submit",login);bindElement("moduleLogoutBtn","click",logout);bindElement("returnModuleHubBtn","click",showModuleHub);bindElement("coreAdminBackBtn","click",showModuleHub);bindElement("coreAdminLogoutBtn","click",logout);bindElement("consultingForm","submit",submitConsultingRequest);$all("[data-open-consulting]").forEach(b=>b.addEventListener("click",openConsultingModal));$all("[data-close-consulting]").forEach(b=>b.addEventListener("click",closeConsultingModal));bindElement("consultingModal","click",e=>{if(e.target===$("consultingModal"))closeConsultingModal();});$("logoutBtn").onclick=logout;$all("[data-open-login]").forEach(b=>b.addEventListener("click",()=>showLogin()));$all("[data-back-landing]").forEach(b=>b.addEventListener("click",showLanding));initLandingPreferences();initAppTheme();
    $all(".nav-btn").forEach(b=>b.onclick=()=>page(b.dataset.page));$all("[data-goto]").forEach(b=>b.onclick=()=>page(b.dataset.goto));$all("[data-close]").forEach(b=>b.onclick=()=>$(b.dataset.close).close());
    $("addEquipmentBtn").onclick=()=>openEquipmentDialog();$("addProductBtn").onclick=()=>openProductDialog();$("addEntryBtn").onclick=openEntryDialog;$("addUserBtn").onclick=()=>openUserDialog();
    bindElement("equipmentForm","submit",saveEquipment);bindElement("productForm","submit",saveProduct);bindElement("productSearch","input",renderProducts);bindElement("equipmentCompanySelect","change",()=>populateEquipmentStructureOptions($("equipmentCompanySelect").value,""));bindElement("entryForm","submit",saveEntry);bindElement("signatureForm","submit",submitSignature);bindElement("cancelForm","submit",submitCancellation);bindElement("businessEndForm","submit",submitBusinessEndForm);bindElement("userForm","submit",saveUser);bindElement("reviewForm","submit",submitReview);bindElement("entryPerformedAt","change",toggleLateEntryFields);bindElement("entryOperationEndAt","change",toggleLateEntryFields);bindElement("entryDurationValue","input",toggleLateEntryFields);bindElement("entryOperationCompleted","change",toggleLateEntryFields);
    bindElement("equipmentSearch","input",renderEquipment);["equipmentCompanyFilter","equipmentDeptFilter","equipmentStatusFilter"].forEach(id=>$(id).addEventListener("change",renderEquipment));
    ["entryCompanyFilter","entryDeptFilter","entryStatusFilter","entryTypeFilter"].forEach(id=>$(id).addEventListener("change",renderEntries));
    bindElement("registerDisplayMode","change",()=>{try{localStorage.setItem("qlogbook-register-display-mode",$("registerDisplayMode").value);}catch(error){}renderEntries();});
    bindElement("addEntrySearchCriterion","click",addSearchCriterion);
    bindElement("entryAdvancedSearch","input",renderEntries);
    bindElement("entryAdvancedSearch","change",renderEntries);
    bindElement("entryAdvancedSearch","click",e=>{const b=e.target.closest("[data-remove-criterion]");if(b){b.closest(".search-row").remove();refreshCriterionRemoveButtons();renderEntries();}});
    bindElement("entryEquipment","change",()=>{fillOptions();syncEntryDepartment();refreshPreviousProductPreview();});bindElement("entryEquipmentSearch","input",()=>{const query=$("entryEquipmentSearch").value.trim().toLocaleLowerCase("fr"),items=visibleEquipment(),matches=items.filter(item=>[item.code,item.name,`${item.code} – ${item.name}`].some(value=>String(value||"").toLocaleLowerCase("fr").includes(query)));$("entryEquipmentSuggestions").innerHTML=matches.slice(0,30).map(item=>`<option value="${esc(item.code)} – ${esc(item.name)}"></option>`).join("");const exact=items.find(item=>[item.code,item.name,`${item.code} – ${item.name}`].some(value=>String(value||"").toLocaleLowerCase("fr")==query));if(exact){const previousProductId=$("entryProduct").value;$("entryEquipment").value=exact.id;$("addEquipmentFromEntry").classList.add("hidden");fillOptions();$("entryEquipment").value=exact.id;const compatibleProduct=db.products.find(item=>item.id===previousProductId&&item.company_id===exact.company_id&&item.active!==false);$("entryProduct").value=compatibleProduct?.id||"";$("entryProductSearch").value=compatibleProduct?`${compatibleProduct.code} – ${compatibleProduct.commercial_name}`:"";syncEntryDepartment();refreshPreviousProductPreview();}else{$("entryEquipment").value="";const add=$("addEquipmentFromEntry");add.textContent=`+ Ajouter ${$("entryEquipmentSearch").value.trim()}`;add.classList.toggle("hidden",!query||!!exact);}});bindElement("entryEquipmentSearch","change",()=>$("entryEquipmentSearch").dispatchEvent(new Event("input")));bindElement("addEquipmentFromEntry","click",()=>openQuickAddFromEntry("equipment",$("entryEquipmentSearch").value));bindElement("entryProductSearch","input",()=>{const query=$("entryProductSearch").value.trim().toLocaleLowerCase("fr"),selectedEquipment=db.equipment.find(item=>item.id===$("entryEquipment").value),items=visibleProducts().filter(item=>!selectedEquipment||item.company_id===selectedEquipment.company_id),matches=items.filter(item=>[item.code,item.commercial_name,item.dci,`${item.code} – ${item.commercial_name}`].some(value=>String(value||"").toLocaleLowerCase("fr").includes(query)));$("entryProductSuggestions").innerHTML=matches.slice(0,30).map(item=>`<option value="${esc(item.code)} – ${esc(item.commercial_name)}"></option>`).join("");const exact=items.find(item=>[item.code,item.commercial_name,`${item.code} – ${item.commercial_name}`].some(value=>String(value||"").toLocaleLowerCase("fr")==query));if(exact){$("entryProduct").value=exact.id;$("addProductFromEntry").classList.add("hidden");}else{$("entryProduct").value="";const add=$("addProductFromEntry");add.textContent=`+ Ajouter ${$("entryProductSearch").value.trim()}`;add.classList.toggle("hidden",!query||!!exact);}});bindElement("entryProductSearch","change",()=>$("entryProductSearch").dispatchEvent(new Event("input")));bindElement("addProductFromEntry","click",()=>openQuickAddFromEntry("product",$("entryProductSearch").value));bindElement("equipmentDialog","close",()=>{if(pendingQuickAdd?.kind==="equipment")pendingQuickAdd=null;});bindElement("productDialog","close",()=>{if(pendingQuickAdd?.kind==="product")pendingQuickAdd=null;});bindElement("entryEquipmentNotRequired","change",()=>{const on=$("entryEquipmentNotRequired").checked;$("entryEquipment").disabled=on;$("entryEquipmentSearch").disabled=on;$("entryEquipmentSearch").required=!on;if(on){$("entryEquipment").value="";$("entryEquipmentSearch").value="";$("addEquipmentFromEntry").classList.add("hidden");$("entryDepartment").value="";}syncEntryDepartment();refreshPreviousProductPreview();});bindElement("entryProductNotRequired","change",()=>{const on=$("entryProductNotRequired").checked;$("entryProduct").disabled=on;$("entryProductSearch").disabled=on;$("entryProductSearch").required=!on;$("entryBatch").disabled=on;if(on){$("entryProduct").value="";$("entryProductSearch").value="";$("addProductFromEntry").classList.add("hidden");$("entryBatch").value="NA";}else if($("entryBatch").value==="NA")$("entryBatch").value="";});bindElement("entryType","change",()=>{syncCleaningType();refreshPreviousProductPreview();});bindElement("entryPerformedAt","change",refreshPreviousProductPreview);bindElement("entryPerformedAt","change",updateOperationEndFromDuration);bindElement("entryDurationValue","input",updateOperationEndFromDuration);bindElement("entryDurationUnit","change",updateOperationEndFromDuration);bindElement("entryOperationCompleted","change",toggleOperationCompletionFields);bindElement("finishOperationForm","submit",submitFinishOperation);bindElement("changePreviousProduct","change",togglePreviousProductOverride);// Le sélecteur historique n’existe plus dans le formulaire de rôles actuel ; ne pas journaliser son absence.
    if($("userRoleSelect"))$("userRoleSelect").addEventListener("change",refreshRoleOptions);bindElement("usersCompanyFilter","change",()=>renderUsers());bindElement("usersStructureFilter","change",()=>renderUsers());bindElement("userDepartment","change",refreshRoleOptions);bindElement("userCompany","change",()=>{const companyId=$("userCompany").value,items=db.structures.filter(s=>s.company_id===companyId&&s.active!==false);$("userDepartment").innerHTML=items.map(s=>`<option value="${esc(s.name)}">${esc(s.name)}</option>`).join("");refreshRoleOptions();});bindElement("settingsCompany","change",refreshSettingsEditor);bindElement("settingsDepartment","change",refreshSettingsEditor);bindElement("addCompanyBtn","click",addCompany);
    if($("refreshAudit"))$("refreshAudit").onclick=renderAudit;["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter"].forEach(id=>bindElement(id,"change",renderAudit));bindElement("auditSearch","input",renderAudit);bindElement("auditIntegrityBtn","click",verifyAuditIntegrity);bindElement("resetAuditFilters","click",()=>{["auditDateFrom","auditDateTo","auditUserFilter","auditActionFilter","auditObjectFilter","auditSearch"].forEach(id=>{const el=$(id);if(el)el.value="";});renderAudit();});$("exportJsonBtn").onclick=exportJson;$("exportCsvBtn").onclick=exportCsv;
    bindElement("archiveFileInput","change",importLocalFile);
    bindElement("dangerAction","change",updateDangerControls);bindElement("dangerEquipmentSelect","change",updateDangerControls);bindElement("executeDangerAction","click",executeDangerAction);
    bindElement("entryEquipment","change",syncMeasuredValueField);initDraggableDialogs();
    bindElement("businessOperationForm","submit",createBusinessOperation);
    bindElement("businessOperationRegister","change",renderBusinessOperationFields);
    bindElement("newBusinessOperationBtn","click",openBusinessOperationDialog);
    bindElement("exportBusinessCsvBtn","click",exportBusinessCsv);
    bindElement("exportBusinessPdfBtn","click",exportBusinessPdf);

    $("exportSelectedEquipmentCsv").onclick=exportSelectedEquipmentCsv;
    $("exportAllEquipmentCsvZip").onclick=exportAllEquipmentCsvZip;
    $("exportPdfBtn").onclick=exportPdfReport;bindElement("entrySortMode","change",renderEntries);
    currentMode="local";
    showLanding();

  }
  // Produit un libellé de rôle fiable sans dépendre d'une fonction historique absente du runtime.
  function getCurrentUserRoleLabel(user){
    const labels={
      global_admin:"Administrateur global",
      collaborator:"Collaborateur",
      structure_verifier:"Vérificateur de structure",
      structure_moderator:"Modérateur entreprise",
      quality_assurance:"Assurance qualité – Vérificateur AQ",
      devi_investigator:"Collaborateur – Investigateur (DEVI)",
      devi_lead_investigator:"Collaborateur – Investigateur principal (DEVI)"
    };
    const roles=[...new Set(Array.isArray(user?.roles)&&user.roles.length?user.roles:[user?.role||"collaborator"])];
    const primary=roles.map(role=>labels[role]||String(role)).filter(Boolean);
    return primary.length>1?`${primary[0]} + ${primary.length-1} autre(s)`:primary[0]||"Rôle non défini";
  }
  // Met à jour l'en-tête en tolérant les éléments facultatifs du portail et tous les profils de rôle.
  function setUserHeader(){
    const fullName=currentUser?.full_name||currentUser?.username||"Utilisateur";
    const name=$("userName"),role=$("userRole"),initials=$("userInitials"),connection=$("connectionLabel");
    if(name)name.textContent=fullName;
    if(role)role.textContent=getCurrentUserRoleLabel(currentUser);
    if(initials)initials.textContent=fullName.trim().slice(0,1).toUpperCase();
    if(connection)connection.textContent="LOCAL · Navigateur";
    $all(".admin-only").forEach(b=>b.classList.toggle("hidden",!isAdmin()));
    $all(".danger-zone").forEach(b=>b.classList.toggle("hidden",!isAdmin()||typeof DEV_MODE==="undefined"||DEV_MODE!==true));
    $all(".moderator-or-admin").forEach(b=>b.classList.toggle("hidden",!canManageUsers()));
    $all(".export-access").forEach(b=>b.classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isQA())));
    $all('.nav-btn[data-page="equipment"],.nav-btn[data-page="audit"]').forEach(b=>b.classList.toggle("hidden",isCollaborator()));
    $("addEquipmentBtn")?.classList.toggle("hidden",!(isAdmin()||currentUser?.role==="structure_verifier"||isModerator()));
    $("addProductBtn")?.classList.toggle("hidden",!(isAdmin()||isModerator()));
    $("addEntryBtn")?.classList.toggle("hidden",!isCollaborator()&&!isQA());
  }
  function refreshAll(){ synchronizeExpiredCleaningStatuses();renderDashboard();renderEquipment();renderProducts();renderEntries();renderAudit();renderUsers();fillOptions();fillExportEquipmentOptions();renderBusinessRegisters(); }
  function table(headers,rows){ if(!rows.length)return '<div class="empty">Aucun enregistrement à afficher.</div>';return `<table><thead><tr>${headers.map(h=>`<th>${h}</th>`).join("")}</tr></thead><tbody>${rows.map(r=>`<tr>${r.map(c=>`<td>${c??"—"}</td>`).join("")}</tr>`).join("")}</tbody></table>`; }
  // Rendu du registre par clés explicites : l'ordre des valeurs d'un tableau ne peut plus décaler les colonnes.
  function keyedTable(columns, records, className=""){
    if(!records.length)return '<div class="empty">Aucun enregistrement à afficher.</div>';
    return `<table class="${className}"><thead><tr>${columns.map(c=>`<th data-column="${esc(c.key)}">${esc(c.label)}</th>`).join("")}</tr></thead><tbody>${records.map(record=>`<tr>${columns.map(c=>`<td data-column="${esc(c.key)}">${c.render?c.render(record):esc(record[c.key]??"—")}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
  }
  function synchronizeExpiredCleaningStatuses(){
    let changed=false;
    for(const equipment of db.equipment){
      const before=equipment.status;
      const result=recomputeEquipmentCleanState(equipment);
      if(result&&before!==equipment.status){
        changed=true;
        audit("RECOMPUTE_EQUIPMENT_CLEAN_STATE","equipment",equipment.id,"État de propreté recalculé pour "+equipment.code,{status:before,cleaning_status:result.previous},{status:equipment.status,cleaning_status:equipment.cleaning_status},"Recalcul selon les paramètres entreprise/structure");
      }
    }
    return changed;
  }
  const badge = s => `<span class="badge ${["Vérifié","Vérifié AQ","Opération vérifiée AQ","Réalisation signée – vérification non requise","Disponible","Propre"].includes(s)?"green":(["Hors service","En maintenance","Annulé"].includes(s)?"red":(["En attente de vérification","En attente de vérification structure","En attente de vérification AQ","Retourné pour correction","Sale"].includes(s)?"amber":""))}">${esc(s)}</span>`;
  function visibleEquipment(){return db.equipment.filter(canSeeEquipment);}
  function visibleEntries(){return db.entries.filter(canSeeEntry);}
  function renderDashboard(){
    const globalAQ=isQA();
    const eq=db.equipment.filter(e=>canSeeEquipment(e));
    const en=globalAQ?db.entries.filter(e=>canSeeEntry(e)):isAdmin()?[]:db.entries.filter(e=>canSeeEntry(e));
    const scopeText=globalAQ?`Périmètre AQ – ${companyName(currentUser.company_id)} – structures autorisées`:isAdmin()?"Compte administrateur – vue globale du parc équipements ; les opérations restent hors du tableau de bord global":`Vue limitée à ${companyName(currentUser.company_id)} – ${currentUser?.department||"—"}`;
    $("dashboardPage").querySelector(".welcome p:not(.eyebrow)").textContent=scopeText;
    $("statEquipment").textContent=eq.length;$("statEntries").textContent=en.length;
    $("statRealized").textContent=en.filter(e=>e.realization_signed_at&&!e.verified_at&&!e.verification_exempt&&e.status!=="Annulé"&&e.status!=="Retourné pour correction").length;
    $("statStructurePending").textContent=en.filter(e=>e.status==="En attente de vérification structure").length;
    $("statQAPending").textContent=en.filter(e=>e.status==="En attente de vérification AQ").length;
    $("statVerified").textContent=en.filter(e=>e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ").length;
    $("statReturned").textContent=en.filter(e=>e.status==="Retourné pour correction").length;$("statExempt").textContent=en.filter(e=>e.verification_exempt).length;
    $("statBlocked").textContent=eq.filter(e=>["Hors service","En maintenance"].includes(e.status)).length;
    const structureQueue=en.filter(e=>e.status==="En attente de vérification structure"&&!e.verification_exempt),qaQueue=en.filter(e=>e.status==="En attente de vérification AQ"&&!e.verification_exempt);
    $("structureQueue").innerHTML=table(["Structure","Identification opération","Équipement","Date","Réalisateur","Action"],structureQueue.map(e=>[esc(e.department),esc(e.operation_code||"—"),esc(e.equipment_code),fmt(e.operation_start_at||e.performed_at),esc(e.realizer_name),`<button class="action-btn" data-queue-detail="${e.id}">Consulter</button>`]));
    $("qaQueue").innerHTML=table(["Structure d’origine","Identification opération","Équipement","Réalisateur","Vérification structure","Action"],qaQueue.map(e=>[esc(e.department),esc(e.operation_code||"—"),esc(e.equipment_code),esc(e.realizer_name),fmt(e.verified_at),`<button class="action-btn" data-queue-detail="${e.id}">Consulter</button>`]));
    $all("[data-queue-detail]").forEach(b=>b.onclick=()=>showDetail(b.dataset.queueDetail));
    const businessEvents=(db.operation_events||[]).filter(event=>{const operation=db.entries.find(entry=>entry.id===event.operation_id);return operation&&!operation.deleted&&canSeeEntry(operation);});
    const businessStructureQueue=businessEvents.filter(event=>event.workflow_stage==="structure_verification"&&currentUser.role==="structure_verifier"&&event.company_id===currentUser.company_id&&event.department===currentUser.department);
    const businessQAQueue=businessEvents.filter(event=>event.workflow_stage==="qa_verification"&&isQA()&&event.company_id===currentUser.company_id);
    $("businessStructureQueue").innerHTML=table(["Opération","Registre","Événement","Déclarant","Date","Action"],businessStructureQueue.map(event=>{const operation=db.entries.find(entry=>entry.id===event.operation_id);return [esc(operation?.operation_code||"—"),esc(operation?.type||"—"),esc(event.event_type==="end"?"Fin":"Début"),esc(event.declared_by_name),fmt(event.declared_at),`<button class="action-btn" data-business-queue="${event.operation_id}">Consulter</button>`];}));
    $("businessQAQueue").innerHTML=table(["Opération","Registre","Événement","Déclarant","Date","Action"],businessQAQueue.map(event=>{const operation=db.entries.find(entry=>entry.id===event.operation_id);return [esc(operation?.operation_code||"—"),esc(operation?.type||"—"),esc(event.event_type==="end"?"Fin":"Début"),esc(event.declared_by_name),fmt(event.declared_at),`<button class="action-btn" data-business-queue="${event.operation_id}">Consulter</button>`];}));
    $("businessStructureQueuePanel").classList.toggle("hidden",currentUser.role!=="structure_verifier");$("businessQAPanel").classList.toggle("hidden",!isQA());
    $all("[data-business-queue]").forEach(button=>button.onclick=()=>showBusinessDetail(button.dataset.businessQueue));
    $("structureQueuePanel").classList.toggle("hidden",!(isQA()||currentUser?.role==="structure_verifier"));$("qaQueuePanel").classList.toggle("hidden",!isQA());
    const processEquipment=eq.filter(x=>x.equipment_type==="process");
    $("processCleaningMonitor").innerHTML=table(["Équipement","Dernier nettoyage majeur validé","Temps restant","Lots restants","État"],processEquipment.map(x=>{
      const cleaning=getCleaningState(x);
      const latest=cleaning.latest;
      return [esc(x.code+" – "+x.name),latest?.operation_end_at?fmt(latest.operation_end_at):"Aucun nettoyage majeur validé avec date de fin",esc(cleaning.daysRemaining===null?"Non activé":cleaning.daysRemaining.toFixed(1)+" jour(s)"),esc(cleaning.lotsRemaining===null?"Non activé":cleaning.lotsRemaining+" lot(s)"),badge(cleaning.state)];
    }));
    const statusEquipment=eq.filter(x=>["Sale","En maintenance"].includes(x.status));$("equipmentStatusList").innerHTML=table(["Équipement","Structure","Statut","Fin validité nettoyage"],statusEquipment.map(x=>[esc(x.code+" – "+x.name),esc(x.department),badge(x.status),esc(x.clean_valid_until?fmt(x.clean_valid_until):"—")]));
    $("recentEntries").innerHTML=table(["Identification de l’opération","Date","Nom de l’équipement","Codification","Type","Désignation","Lot","Réalisateur","Statut"],en.slice().sort((a,b)=>new Date(b.created_at)-new Date(a.created_at)).slice(0,8).map(e=>[esc(e.operation_code||"—"),datePart(e.operation_start_at||e.performed_at)+" "+timePart(e.operation_start_at||e.performed_at),esc(e.equipment_name||"—"),esc(e.equipment_code||"—"),esc(e.type),esc(e.designation||e.product||"—"),esc(e.batch||"—"),esc(e.realizer_name||"—"),badge(e.status)]));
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
    const selectedEquipment=db.equipment.find(item=>item.id===$("entryEquipment").value);
    const products=visibleProducts().filter(product=>!selectedEquipment||product.company_id===selectedEquipment.company_id);
    const previousProduct=$("entryProduct").value;
    $("entryProduct").innerHTML=products.length?products.map(p=>`<option value="${esc(p.id)}">${esc(p.code)} – ${esc(p.commercial_name)} · ${esc(p.dci)}</option>`).join(""):'<option value="">Aucun produit identifié pour cette entreprise</option>';
    if(products.some(p=>p.id===previousProduct))$("entryProduct").value=previousProduct;
    const selectedType=$("entryType").value;
    renderEntryOperationTypes(eq.find(e=>e.id===$("entryEquipment").value)?.department||eq[0]?.department||currentUser.department,selectedType);
    $("entryTypeFilter").innerHTML='<option value="">Tous les types</option>'+TYPES.map(t=>`<option>${esc(t)}</option>`).join("");
    const companyOptions=isAdmin()?db.companies:db.companies.filter(c=>c.id===currentUser.company_id);
    ["equipmentCompanyFilter","entryCompanyFilter"].forEach(id=>{const el=$(id);if(el)el.innerHTML='<option value="">Toutes les entreprises autorisées</option>'+companyOptions.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");});
    const visibleDepartments=[...new Set(visibleEquipment().map(e=>e.department).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"fr"));
    ["equipmentDeptFilter","entryDeptFilter"].forEach(id=>{const el=$(id);if(el)el.innerHTML='<option value="">Toutes les structures autorisées</option>'+visibleDepartments.map(d=>`<option value="${esc(d)}">${esc(d)}</option>`).join("");});
    const productCompany=$("productCompanySelect");
    if(productCompany){const previous=productCompany.value;productCompany.innerHTML=companyOptions.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join("");productCompany.value=companyOptions.some(c=>c.id===previous)?previous:(currentUser?.company_id||companyOptions[0]?.id||"");productCompany.disabled=!isAdmin();}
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
  // Retourne les produits du périmètre de l’entreprise active, sans créer de registre secondaire.
  function visibleProducts(){return (db.products||[]).filter(product=>product.active!==false&&(isAdmin()||product.company_id===currentUser?.company_id));}
  // Affiche le référentiel des produits dans une rubrique du registre principal.
  function renderProducts(){const q=($("productSearch")?.value||"").trim().toLocaleLowerCase("fr");const data=visibleProducts().filter(p=>[p.code,p.commercial_name,p.dci,p.pharmaceutical_form,companyName(p.company_id)].join(" ").toLocaleLowerCase("fr").includes(q));$("productsTable").innerHTML=table(["Code produit","Nom commercial","DCI","Forme pharmaceutique","Entreprise","Actions"],data.map(p=>[`<b>${esc(p.code)}</b>`,esc(p.commercial_name),esc(p.dci),esc(p.pharmaceutical_form),esc(companyName(p.company_id)),(isAdmin()||isModerator())?`<button class="action-btn" data-editproduct="${esc(p.id)}">Modifier</button>`:"—"]));$all("[data-editproduct]").forEach(button=>button.onclick=()=>openProductDialog(button.dataset.editproduct));}
  // Conserve les règles de gestion existantes du parc équipements.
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
  // Affiche uniquement les actions compatibles avec l'étape réelle du workflow de chaque opération.
  function renderEntries(){
    const co=$("entryCompanyFilter").value,dep=$("entryDeptFilter").value,st=$("entryStatusFilter").value,typ=$("entryTypeFilter").value;
    const sortMode=$("entrySortMode")?.value||"start";
    const sortDate=e=>sortMode==="declaration"?(e.declaration_at||e.system_entered_at):(e.operation_start_at||e.performed_at);
    const data=visibleEntries().filter(e=>!e.register_id&&searchCriteriaMatch(e)&&(!co||e.company_id===co)&&(!dep||e.department===dep)&&(!st||e.status===st)&&(!typ||e.type===typ)).sort((a,b)=>new Date(sortDate(b))-new Date(sortDate(a)));
    const records=data.map(e=>{
      const actions=[];
      const finishDeclaration=db.entries.find(x=>x.parent_entry_id===e.id&&x.declaration_kind==="operation_end"&&!x.deleted); // Référence utilisée uniquement pour empêcher une seconde déclaration de fin.
      if(e.operation_completed===false&&!finishDeclaration&&e.status!=="Annulé"&&currentUser.role==="collaborator"&&canSeeEntry(e))actions.push(`<button class="action-btn primary" data-finish-operation="${e.id}">Déclarer la fin de l’opération</button>`);
      if(canSignRealization(e))actions.push(`<button class="action-btn" data-realize="${e.id}">Signer réalisation</button>`);
      if(canVerifyStructure(e))actions.push(`<button class="action-btn primary" data-verify="${e.id}">Vérifier</button>`);
      if(isQA()&&canSeeEntry(e)&&e.workflow_stage==="qa_verification"&&e.status==="En attente de vérification AQ"&&e.realization_signed_at&&e.verified_at&&e.verified_by_id&&!e.verified_by_qa_at&&!e.verification_exempt&&e.realization_signed_by_id!==currentUser.id&&e.verified_by_id!==currentUser.id)actions.push(`<button class="action-btn" data-verifyqa="${e.id}">Vérification AQ</button>`);
      if(((isQA()&&sameCompany(e)&&e.status==="En attente de vérification AQ"&&e.workflow_stage==="qa_verification")||(currentUser.role==="structure_verifier"&&sameCompany(e)&&currentUser.department===e.department&&e.status==="En attente de vérification structure"&&e.workflow_stage==="structure_verification")))actions.push(`<button class="action-btn danger-btn" data-reject="${e.id}">Refuser / retourner</button>`);
      if(e.status==="Retourné pour correction"&&e.declared_by_id===currentUser.id)actions.push(`<button class="action-btn" data-correct="${e.id}">Corriger</button>`);
      if(canCancelEntry(e))actions.push(`<button class="action-btn danger-btn" data-cancel="${e.id}">Annuler</button>`);
      if(e.attachment)actions.push(`<button class="action-btn" data-attachment="${e.id}">Pièce jointe</button>`);
      actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);
      if(e.deleted){actions.length=0;actions.push(`<button class="action-btn" data-detail="${e.id}">Détails</button>`);}else if(isAdmin())actions.push(`<button class="action-btn danger-btn" data-deleteentry="${e.id}">Supprimer</button>`);
      // Les dates de fin affichées sur la ligne initiale proviennent exclusivement de cette ligne ; aucune lecture de la déclaration liée.
      const initialInProgress=e.declaration_kind==="operation_in_progress"||e.operation_completed===false;
      return {id:e.id,operation_code:e.operation_code||"—",company:companyName(e.company_id),site_id:e.site_id||db.equipment.find(item=>item.id===e.equipment_id)?.site_id||"—",declaration_date:datePart(e.declaration_at||e.system_entered_at),declaration_time:timePart(e.declaration_at||e.system_entered_at),start_date:datePart(e.operation_start_at||e.performed_at),start_time:timePart(e.operation_start_at||e.performed_at),end_date:initialInProgress?"En cours":(datePart(e.operation_end_at)||"—"),end_time:initialInProgress?"En cours":(timePart(e.operation_end_at)||"—"),duration:e.operation_duration_minutes!=null?`${Math.floor(e.operation_duration_minutes/60)} h ${e.operation_duration_minutes%60} min`:"—",equipment_name:e.equipment_name||"—",equipment_code:e.equipment_code||"—",department:e.department||"—",type:e.type||"—",cleaning_subtype:e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—",previous_product:e.previous_product||"—",previous_batch:e.previous_batch||"—",designation:e.designation||e.product||"—",batch:e.batch||"—",realizer_name:e.realizer_name||"—",status:e.status||"—",cancellation_reason:e.cancellation_reason||"—",actions:actions.join(" ")};
    });
    // Le mode nécessaire reprend strictement les colonnes essentielles de l'extraction PDF nécessaire.
    const displayMode=$("registerDisplayMode")?.value||"complete";
    const necessaryColumns=[
      {key:"declaration_datetime",label:"Date et heure de déclaration"},
      {key:"previous_product",label:"Produit précédent"},
      {key:"previous_batch",label:"N° de lot du produit précédent"},
      {key:"start_date",label:"Date de début"},
      {key:"start_time",label:"Heure de début"},
      {key:"type",label:"Type d’opération"},
      {key:"description",label:"Description / opération réalisée"},
      {key:"designation",label:"Désignation"},
      {key:"batch",label:"N° de lot"},
      {key:"measured_value",label:"Valeur mesurée"},
      {key:"realizer_name",label:"Réalisateur"},
      {key:"verified_by",label:"Vérificateur structure"},
      {key:"verified_by_qa",label:"Vérificateur AQ"},
      {key:"observation",label:"Observation"},
      {key:"operation_code",label:"Identification de l’opération"}
    ];
    const hasMeasurement=data.some(e=>e.equipment_type==="measurement"||db.equipment.find(q=>q.company_id===e.company_id&&(e.equipment_id?q.id===e.equipment_id:q.code===e.equipment_code))?.equipment_type==="measurement");
    const necessaryRecords=records.map((row,index)=>{const e=data[index],declaration=e.declaration_at||e.system_entered_at||e.created_at;return {...row,declaration_datetime:declaration?fmt(declaration):"—",description:e.description||"—",measured_value:e.measured_value??"—",verified_by:e.verified_by||e.verified_by_name||"—",verified_by_qa:e.verified_by_qa||e.verified_by_qa_name||"—",observation:e.observation||"—"};});
    const columns=[
      {key:"operation_code",label:"Identification opération"},{key:"company",label:"Entreprise"},
      {key:"declaration_date",label:"Date déclaration"},{key:"declaration_time",label:"Heure déclaration"},
      {key:"start_date",label:"Date début"},{key:"start_time",label:"Heure début"},
      {key:"end_date",label:"Date fin"},{key:"end_time",label:"Heure fin"},{key:"duration",label:"Durée"},
      {key:"equipment_name",label:"Nom de l’équipement"},{key:"equipment_code",label:"Codification équipement"},
      {key:"department",label:"Structure"},{key:"site_id",label:"Site"},{key:"type",label:"Type de registre"},{key:"cleaning_subtype",label:"Nature du nettoyage"},
      {key:"previous_product",label:"Produit précédent"},{key:"previous_batch",label:"N° lot produit précédent"},{key:"designation",label:"Désignation"},{key:"batch",label:"N° de lot"},{key:"realizer_name",label:"Réalisateur"},
      {key:"status",label:"Statut",render:r=>badge(r.status)},{key:"cancellation_reason",label:"Motif annulation"},{key:"actions",label:"Actions",render:r=>r.actions}
    ];
    const visibleColumns=displayMode==="necessary"?necessaryColumns.filter(column=>column.key!=="measured_value"||hasMeasurement).concat([{key:"actions",label:"Actions",render:r=>r.actions}]):columns;
    $("entriesTable").innerHTML=keyedTable(visibleColumns,displayMode==="necessary"?necessaryRecords:records,"register-table");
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