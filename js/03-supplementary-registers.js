/* Registres supplémentaires : catalogue, affichage, opérations et exports. */
let activeBusinessEventId=null,businessEndOperationId=null;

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
    {key:"reagent_tracking",name:"Registre de suivi des réactifs",description:"Mouvements des réactifs préalablement créés dans le catalogue.",fields:[{label:"Type de mouvement",key:"movement_type",type:"select",options:["Réception","Consommation","Retour de consommation","Transfert entrant","Transfert sortant","Inventaire","Ajustement positif","Ajustement négatif","Mise en quarantaine","Libération","Élimination"],required:true},{label:"Quantité mouvementée",key:"movement_quantity",type:"number",required:true},{label:"Motif / justification",key:"movement_reason",type:"textarea",required:true},{label:"Référence documentaire",key:"movement_reference",type:"text",required:false}]},
    {key:"spare_parts_tracking",name:"Registre de suivi des pièces de rechange",description:"Mouvements des pièces préalablement créées dans le catalogue.",fields:[{label:"Type de mouvement",key:"movement_type",type:"select",options:["Réception","Sortie pour intervention","Installation sur équipement","Retour de pièce non utilisée","Transfert entrant","Transfert sortant","Inventaire","Ajustement positif","Ajustement négatif","Mise au rebut"],required:true},{label:"Quantité mouvementée",key:"movement_quantity",type:"number",required:true},{label:"Motif / intervention",key:"movement_reason",type:"textarea",required:true},{label:"Référence intervention",key:"movement_reference",type:"text",required:false}]}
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
  function predefinedRegisterIsActive(register){
    return !!register && register.active===true && register.display_status!=="disabled";
  }
  function availableBusinessRegisters(){
    return (db.registers||[]).filter(r=>r.predefined_key&&predefinedRegisterIsActive(r)&&r.display_status!=="hidden"&&
      (isAdmin()||(r.company_id===currentUser?.company_id&&
      canSeeDepartment(r.department,r.company_id,r.structure_id))));
  }
  function mainRegisterEnabled(companyId,structureId){return db.settings?.register_access?.[companyId]?.[structureId]?.main!==false;}
  function renderPredefinedRegisterAdmin(){
    const host=$("predefinedRegisterAdmin");if(!host)return;if(!isAdmin()){host.innerHTML="";return;}
    const companies=db.companies||[],previousCompany=$("registerAdminCompany")?.value;
    const companyId=companies.some(c=>c.id===previousCompany)?previousCompany:(companies[0]?.id||"");
    const structures=(db.structures||[]).filter(s=>s.company_id===companyId&&s.active!==false),previousStructure=$("registerAdminStructure")?.value;
    const structureId=structures.some(s=>s.id===previousStructure)?previousStructure:(structures[0]?.id||"");
    host.innerHTML='<div class="form-grid register-admin-selectors"><label>Entreprise<select id="registerAdminCompany">'+companies.map(c=>'<option value="'+esc(c.id)+'" '+(c.id===companyId?"selected":"")+'">'+esc(c.name)+'</option>').join("")+'</select></label><label>Structure<select id="registerAdminStructure">'+structures.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===structureId?"selected":"")+'">'+esc(s.name)+'</option>').join("")+'</select></label></div>';
    const selected=structures.find(s=>s.id===structureId);
    const mainChoice='<label class="register-choice"><input type="checkbox" data-main-register-toggle="1" '+(mainRegisterEnabled(companyId,structureId)?"checked":"")+'><span><b>Registre principal</b><small>Suivi des opérations sur les équipements.</small></span></label>';
    const choices=PREDEFINED_REGISTERS.map(t=>{const r=db.registers.find(x=>x.predefined_key===t.key&&x.company_id===companyId&&x.structure_id===structureId);const enabled=predefinedRegisterIsActive(r);return '<label class="register-choice"><input type="checkbox" data-register-toggle="'+esc(r?.id||"")+'" '+(enabled?"checked":"")+' '+(!r?"disabled":"")+'><span><b>'+esc(t.name)+'</b><small>'+esc(t.description||"")+'</small><small class="register-choice-state">'+(enabled?"✓ Activé et affiché":"Non activé")+'</small></span></label>';}).join("");
    host.insertAdjacentHTML("beforeend",selected?'<div class="register-choice-grid">'+mainChoice+choices+'</div>':'<div class="empty">Aucune structure active pour cette entreprise.</div>');
    $("registerAdminCompany").onchange=()=>renderPredefinedRegisterAdmin();$("registerAdminStructure").onchange=()=>renderPredefinedRegisterAdmin();
    host.querySelector("[data-main-register-toggle]")?.addEventListener("change",event=>{if(!isAdmin())return;db.settings=db.settings||{};db.settings.register_access=db.settings.register_access||{};db.settings.register_access[companyId]=db.settings.register_access[companyId]||{};db.settings.register_access[companyId][structureId]={...(db.settings.register_access[companyId][structureId]||{}),main:!!event.target.checked};audit("CONFIGURE_MAIN_REGISTER","register_access",structureId,"Accès au registre principal modifié pour "+companyName(companyId)+" / "+selected?.name+".",null,{main:!!event.target.checked});saveDB();renderBusinessRegisters();toast("Accès au registre principal mis à jour.");});
    host.querySelectorAll("[data-register-toggle]").forEach(input=>input.addEventListener("change",()=>{if(!isAdmin())return;const r=db.registers.find(x=>x.id===input.dataset.registerToggle);if(!r)return;const old={active:r.active,display_status:r.display_status||"displayed"};r.active=input.checked;r.display_status=input.checked?"displayed":"disabled";audit("CONFIGURE_REGISTER","register_definitions",r.id,(r.active?"Activation":"Désactivation")+" du registre "+r.name+" pour "+companyName(r.company_id)+" / "+r.department+".",old,{active:r.active,display_status:r.display_status});saveDB();renderBusinessRegisters();toast("Configuration du registre enregistrée.");}));
  }

  function renderBusinessRegisters(){
    // Le menu latéral est indépendant du panneau d’administration des registres.
    ensurePredefinedRegisters();
    renderPredefinedRegisterAdmin();
    const registers=availableBusinessRegisters();
    const navHost=$("sidebarRegisterNav");
    const tabs=[...(mainRegisterEnabled(currentUser?.company_id,currentUser?.structure_id)||isAdmin()?[{id:"main",label:"Registre principal",icon:"▤"}]:[]),...registers.flatMap(r=>r.predefined_key==="reagent_tracking"?[{id:"catalog:reagent",label:"Réactifs",icon:"⚗"},{id:r.id,label:r.name,icon:"▣"}]:r.predefined_key==="spare_parts_tracking"?[{id:"catalog:spare",label:"Pièces de rechange",icon:"⚙"},{id:r.id,label:r.name,icon:"▣"}]:[{id:r.id,label:r.name+(isAdmin()?" — "+companyName(r.company_id)+" / "+r.department:""),icon:"▣"}])];
    const uniqueTabs=[...new Map(tabs.map(t=>[t.id,t])).values()];
    if(!uniqueTabs.some(t=>t.id===window.activeBusinessRegisterTab))window.activeBusinessRegisterTab=uniqueTabs[0]?.id||"main";
    if(navHost){
      navHost.innerHTML=uniqueTabs.map(t=>'<button type="button" class="nav-btn register-nav-btn '+(t.id===window.activeBusinessRegisterTab?'active':'')+'" data-page="entries" data-register-nav="'+esc(t.id)+'" title="'+esc(t.label)+'" aria-label="'+esc(t.label)+'"><span class="nav-icon">'+t.icon+'</span><span class="nav-label">'+esc(t.label)+'</span></button>').join("");
      navHost.querySelectorAll("[data-register-nav]").forEach(btn=>btn.onclick=()=>{window.activeBusinessRegisterTab=btn.dataset.registerNav;page("entries");renderBusinessRegisters();});
    }
    const mainActive=window.activeBusinessRegisterTab==="main";
    $("entriesTable")?.closest(".panel")?.classList.toggle("hidden",!mainActive);
    $("businessOperationsPanel")?.classList.toggle("hidden",mainActive);
    $("addEntryBtn")?.classList.toggle("hidden",!mainActive||(!isCollaborator()&&!isQA())||(isQA()&&!visibleEquipment().length));
    $("newBusinessOperationBtn")?.classList.toggle("hidden",mainActive||window.activeBusinessRegisterTab.startsWith("catalog:"));
    const activeRegister=registers.find(r=>r.id===window.activeBusinessRegisterTab);
    if($("businessOperationsTitle"))$("businessOperationsTitle").textContent=window.activeBusinessRegisterTab==="catalog:reagent"?"Catalogue des réactifs":window.activeBusinessRegisterTab==="catalog:spare"?"Catalogue des pièces de rechange":activeRegister?activeRegister.name:"Registre complémentaire";
    if($("businessOperationsDescription"))$("businessOperationsDescription").textContent=window.activeBusinessRegisterTab.startsWith("catalog:")?"Référentiel des articles autorisés dans la structure.":activeRegister?activeRegister.description||"Registre complémentaire":"Déclarations configurées pour votre entreprise et votre structure.";
    if(!$("entriesPage")?.classList.contains("hidden"))$("pageTitle").textContent=window.activeBusinessRegisterTab==="catalog:reagent"?"Réactifs":window.activeBusinessRegisterTab==="catalog:spare"?"Pièces de rechange":activeRegister?activeRegister.name:"Registre principal";
    renderInventoryCatalog(window.activeBusinessRegisterTab);
    const catalogMode=window.activeBusinessRegisterTab==="catalog:reagent"||window.activeBusinessRegisterTab==="catalog:spare";
    $("businessOperationsTable")?.classList.toggle("hidden",catalogMode);
    const businessRegisterTable=$("businessRegisterTable");
    if(businessRegisterTable){
      const selectedCompanyId=$("registerAdminCompany")?.value||currentUser?.company_id,selectedStructureId=$("registerAdminStructure")?.value;const scopedRegisters=(db.registers||[]).filter(r=>r.predefined_key&&(isAdmin()?(r.company_id===selectedCompanyId&&(!selectedStructureId||r.structure_id===selectedStructureId)):(r.company_id===currentUser?.company_id&&canSeeDepartment(r.department,r.company_id,r.structure_id))));
      const statusOf=r=>!predefinedRegisterIsActive(r)?"disabled":r.display_status==="hidden"?"hidden":"displayed";
      const statusLabel={displayed:"Affiché",hidden:"Masqué",disabled:"Désactivé"};
      businessRegisterTable.innerHTML=scopedRegisters.length?'<table><thead><tr><th>Registre supplémentaire</th><th>Structure</th><th>Champs prédéfinis</th><th>Statut</th></tr></thead><tbody>'+scopedRegisters.map(r=>'<tr><td><b>'+esc(r.name)+'</b><small>'+esc(r.description||"")+'</small></td><td>'+esc(r.department)+'</td><td>'+(r.fields||[]).length+'</td><td>'+(isAdmin()?'<select class="register-status-select" data-register-status="'+esc(r.id)+'"><option value="displayed" '+(statusOf(r)==="displayed"?"selected":"")+'>Affiché</option><option value="hidden" '+(statusOf(r)==="hidden"?"selected":"")+'>Masqué</option><option value="disabled" '+(statusOf(r)==="disabled"?"selected":"")+'>Désactivé</option></select>':'<span class="badge '+(statusOf(r)==="displayed"?"green":statusOf(r)==="hidden"?"yellow":"red")+'">'+statusLabel[statusOf(r)]+'</span>')+'</td></tr>').join("")+'</tbody></table>':'<div class="empty">Aucun registre supplémentaire configuré pour ton entreprise et ta structure. Le registre principal reste disponible.</div>';
      businessRegisterTable.querySelectorAll("[data-register-status]").forEach(select=>select.addEventListener("change",()=>{if(!isAdmin())return;const r=db.registers.find(x=>x.id===select.dataset.registerStatus);if(!r)return;const previous={active:!!r.active,display_status:r.display_status||"displayed"},next=select.value;r.active=next!=="disabled";r.display_status=next==="hidden"?"hidden":"displayed";if(next==="disabled")r.display_status="disabled";audit("CONFIGURE_REGISTER_VISIBILITY","register_definitions",r.id,"Statut du registre "+r.name+" modifié : "+statusLabel[next]+".",previous,{active:r.active,display_status:r.display_status},"Modification du statut d’affichage du registre supplémentaire.");saveDB();renderBusinessRegisters();toast("Statut du registre mis à jour : "+statusLabel[next]+".");}));
    }
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id));
    const visible=ops.filter(x=>(isAdmin()||canSeeEntry(x))&&(x.register_id===window.activeBusinessRegisterTab));
    const rows=[];
    for(const op of visible){
      recomputeBusinessOperationStatus(op);
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      rows.push({op,event:events.find(e=>e.event_type==="end")||null,mode:"B"});
    }
    $("businessOperationsTable").innerHTML=rows.length?'<table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Début</th><th>Fin</th><th>Déclarant</th><th>Statut opération</th><th>Statut événement</th><th>Signatures</th><th>Données métier</th><th>Action</th></tr></thead><tbody>'+rows.map(({op,event,mode})=>{
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      const endEvent=events.find(e=>e.event_type==="end");
      const end=event?.event_type==="end"?event.event_at:(endEvent?.event_at||op.operation_end_at);
      const eventLabel="Opération complète";
      const action=op.deleted?"Supprimé logiquement":(event?.event_type==="end"?(event.workflow_stage!=="completed"?businessEventAction(event):"Vérifiée AQ"):(endEvent?"Fin déclarée – vérification en cours":'<button class="secondary" data-business-end="'+esc(op.id)+'">Déclarer la fin</button>'));
      return '<tr><td>'+esc(op.operation_code)+'</td><td>'+esc(op.type)+'</td><td>'+esc(op.department)+'</td><td>Mode '+mode+'</td><td>'+eventLabel+'</td><td>'+esc(fmt(op.operation_start_at))+'</td><td>'+esc(end?fmt(end):"En attente")+'</td><td>'+esc(op.realizer_name||op.created_by_name)+'</td><td>'+esc(op.status)+'</td><td>'+esc(event?.status||"—")+'</td><td>'+businessEventSignaturesHtml(mode,events,event)+'</td><td>'+businessValuesHtml(op)+'</td><td><button type="button" class="action-btn" data-business-detail="'+esc(op.id)+'">Détails</button> '+action+(isAdmin()&&!op.deleted?'<button class="action-btn danger-btn" data-deleteentry="'+esc(op.id)+'">Supprimer</button>':'')+'</td></tr>';
    }).join("")+'</tbody></table>':'<div class="empty">Aucune déclaration de registre supplémentaire pour le moment.</div>';
    $("businessOperationsTable").querySelectorAll("[data-business-detail]").forEach(b=>b.onclick=()=>showBusinessDetail(b.dataset.businessDetail));
    $("businessOperationsTable").querySelectorAll("[data-business-end]").forEach(b=>b.onclick=()=>declareBusinessEnd(b.dataset.businessEnd));
    $("businessOperationsTable").querySelectorAll("[data-event-sign]").forEach(b=>b.onclick=()=>signBusinessEvent(b.dataset.eventSign,b.dataset.stage));$("businessOperationsTable").querySelectorAll("[data-deleteentry]").forEach(b=>b.onclick=()=>logicallyDeleteEntry(b.dataset.deleteentry));
    const select=$("businessOperationRegister");
    if(select){select.innerHTML=registers.map(r=>'<option value="'+esc(r.id)+'">'+esc(r.name)+' – '+esc(r.department)+'</option>').join("");if(window.activeBusinessRegisterTab!=="main"&&registers.some(r=>r.id===window.activeBusinessRegisterTab))select.value=window.activeBusinessRegisterTab;}
  }
  function businessEventSignaturesHtml(mode,events,event){
    const source=events;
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
    const inventory=op.inventory_kind?'<div><b>Article :</b> '+esc(op.article_code+" – "+op.article_designation)+'</div><div><b>Unité :</b> '+esc(op.article_unit)+'</div><div><b>Stock avant :</b> '+esc(inventoryFormat(op.inventory_stock_before))+" "+esc(op.article_unit)+'</div><div><b>Stock après mouvement :</b> '+esc(inventoryFormat(op.inventory_stock_after??inventoryStock(op.inventory_kind,op.article_id)))+" "+esc(op.article_unit)+'</div>':"";
    if(!fields.length)return inventory||'<span class="muted">—</span>';
    return inventory+fields.map(f=>{const value=op[f.key];const display=f.type==="checkbox"?(value?"Oui":"Non"):f.type==="datetime-local"?(value?fmt(value):"—"):(value===null||value===undefined||value===""?"—":String(value));return '<div><b>'+esc(f.label)+' :</b> '+esc(display)+'</div>';}).join("");
  }
  function eventsDate(value){return value?fmt(value):"—";}
  function recomputeBusinessOperationStatus(operation){
    if(!operation||operation.deleted||operation.status==="Annulé")return;
    const events=db.operation_events.filter(event=>event.operation_id===operation.id&&!event.deleted);
    if(!events.length)return;
    if(events.every(event=>event.workflow_stage==="completed"&&event.status==="Vérifié AQ"))operation.status="Vérifiée AQ";
    else if(events.some(event=>event.workflow_stage==="qa_verification"))operation.status="En attente de vérification AQ";
    else if(events.some(event=>event.workflow_stage==="structure_verification"))operation.status="En attente de vérification structure";
    else operation.status="Brouillon";
  }
  function businessEventAction(event){
    const operation=db.entries.find(x=>x.id===event.operation_id);if(!operation||!canSeeEntry(operation))return "En attente";
    const stage=event.workflow_stage;
    let allowed=false,next="";
    if(stage==="realization"&&event.declared_by_id===currentUser?.id){allowed=true;next="realization";}
    else if(stage==="structure_verification"&&currentUser?.role==="structure_verifier"&&currentUser.department===event.department&&event.declared_by_id!==currentUser.id&&event.event_data?.signature_realization?.signer_id!==currentUser.id){allowed=true;next="structure_verification";}
    else if(stage==="qa_verification"&&isQA()&&event.event_data?.signature_realization?.signer_id!==currentUser.id&&event.event_data?.signature_structure_verification?.signer_id!==currentUser.id){allowed=true;next="qa_verification";}
    return allowed?`<button class="secondary" data-event-sign="${esc(event.id)}" data-stage="${next}">Signer : ${next==="realization"?"Réalisation":next==="structure_verification"?"Superviseur":"AQ"}</button>`:"En attente";
  }
  function declareBusinessEnd(id){
    const operation=db.entries.find(x=>x.id===id);
    if(!operation||operation.deleted||!canSeeEntry(operation)||operation.status==="Annulé")return;
    if(!isCollaborator()&&!isQA()){toast("Déclaration de fin réservée aux collaborateurs et à l’AQ.");return;}
    if(db.operation_events.some(event=>event.operation_id===id&&event.event_type==="end"&&!event.deleted)){toast("La fin de cette opération est déjà déclarée.");return;}
    businessEndOperationId=id;$("businessEndForm").reset();$("businessEndAt").value=toLocalInputValue(new Date());$("businessEndDialog").showModal();
  }
  function submitBusinessEndForm(e){
    e.preventDefault();const operation=db.entries.find(x=>x.id===businessEndOperationId),raw=$("businessEndAt").value;if(!operation||!raw)return;
    const date=new Date(raw),start=new Date(operation.operation_start_at||operation.performed_at);
    if(Number.isNaN(+date)||date>new Date()||date<start){toast("Date de fin invalide : elle doit être comprise entre le début et maintenant.");return;}
    if(db.operation_events.some(event=>event.operation_id===operation.id&&event.event_type==="end"&&!event.deleted)){toast("La fin de cette opération est déjà déclarée.");return;}
    const now=new Date(),event={id:localId(),operation_id:operation.id,company_id:operation.company_id,department:operation.department,event_type:"end",event_at:date.toISOString(),declared_at:now.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,workflow_stage:"realization",status:"Brouillon",event_data:{description:"Déclaration différée de fin"},created_at:now.toISOString()};
    db.operation_events.push(event);operation.operation_end_at=event.event_at;recomputeBusinessOperationStatus(operation);audit("DECLARE_BUSINESS_END","operation_events",event.id,"Fin déclarée pour "+operation.operation_code+".",null,event);saveDB();$("businessEndDialog").close();refreshAll();toast("Fin déclarée. Confirme maintenant la signature de réalisation.");signBusinessEvent(event.id,"realization");businessEndOperationId=null;
  }
  function signBusinessEvent(id,stage){
    const dialog=$("signatureDialog");
    if(dialog&&!dialog.dataset.businessCloseBound){dialog.addEventListener("close",()=>{activeBusinessEventId=null;});dialog.dataset.businessCloseBound="1";}
    const event=db.operation_events.find(x=>x.id===id);if(!event)return;const operation=db.entries.find(x=>x.id===event.operation_id);
    if(!operation||operation.deleted||!canSeeEntry(operation)){toast("Opération hors de ton périmètre d’habilitation.");return;}
    activeBusinessEventId=id;signatureAction=stage;const titles={realization:"Signer le début / la fin",structure_verification:"Vérification de structure",qa_verification:"Vérification finale AQ"};
    $("signatureTitle").textContent=titles[stage]||"Signature événement";$("signatureEntryInfo").textContent=operation.operation_code+" · "+(event.event_type==="end"?"Déclaration de fin":"Déclaration de début")+" · "+operation.department;
    $("signatureForm").reset();$("signatureDialog").showModal();
  }
  async function submitBusinessEventSignature(e){
    e.preventDefault();const event=db.operation_events.find(x=>x.id===activeBusinessEventId),operation=event&&db.entries.find(x=>x.id===event.operation_id);
    if(!event||!operation||operation.deleted||!canSeeEntry(operation)){toast("Événement introuvable ou hors périmètre.");activeBusinessEventId=null;return;}
    const password=String(e.target.elements.password.value||""),comment=String(e.target.elements.comment.value||"").trim();
    if(!password||String(currentUser.password||"")!==password){audit("FAILED_BUSINESS_SIGNATURE","operation_events",event.id,"Échec de confirmation de signature d’un événement.",null,{actor_id:currentUser.id},"Mot de passe absent ou incorrect");toast("Mot de passe incorrect : signature refusée.");return;}
    const now=new Date().toISOString(),old={workflow_stage:event.workflow_stage,status:event.status};event.event_data=event.event_data||{};
    if(signatureAction==="realization"){if(event.declared_by_id!==currentUser.id||event.workflow_stage!=="realization"){toast("Seul le déclarant initial peut signer la réalisation.");return;}event.event_data.signature_realization={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};event.workflow_stage="structure_verification";event.status="En attente de vérification structure";}
    else if(signatureAction==="structure_verification"){if(currentUser.role!=="structure_verifier"||currentUser.company_id!==event.company_id||currentUser.department!==event.department||event.workflow_stage!=="structure_verification"||event.declared_by_id===currentUser.id||event.event_data.signature_realization?.signer_id===currentUser.id){toast("Vérification réservée à un superviseur distinct du déclarant et du réalisateur.");return;}event.event_data.signature_structure_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};event.workflow_stage="qa_verification";event.status="En attente de vérification AQ";}
    else if(signatureAction==="qa_verification"){if(!isQA()||currentUser.company_id!==event.company_id||event.workflow_stage!=="qa_verification"||event.event_data.signature_realization?.signer_id===currentUser.id||event.event_data.signature_structure_verification?.signer_id===currentUser.id){toast("La vérification AQ doit être effectuée par un AQ distinct du réalisateur et du vérificateur de structure.");return;}event.event_data.signature_qa_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};event.workflow_stage="completed";event.status="Vérifié AQ";}
    else return;
    recomputeBusinessOperationStatus(operation);audit("SIGN_BUSINESS_EVENT","operation_events",event.id,"Signature "+signatureAction+" – "+event.operation_id+".",old,{workflow_stage:event.workflow_stage,status:event.status});
    saveDB();activeBusinessEventId=null;$("signatureDialog").close();refreshAll();toast("Signature de l’événement enregistrée localement.");
  }
  async function signBusinessEvent(id,stage){
 const ev=db.operation_events.find(x=>x.id===id);if(!ev)return;const operation=db.entries.find(x=>x.id===ev.operation_id);if(!operation||operation.deleted||!canSeeEntry(operation)){toast("Opération hors de ton périmètre d’habilitation.");return;}const password=prompt("Confirme ton identité en saisissant ton mot de passe :");if(password===null)return;if(String(currentUser.password||"")!==password){toast("Mot de passe incorrect : signature refusée.");return;}const comment=prompt("Commentaire de signature (facultatif) :")||"",now=new Date().toISOString();
 if(stage==="realization"){if(ev.declared_by_id!==currentUser.id||ev.workflow_stage!=="realization"){toast("Seul le déclarant peut signer la réalisation.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_realization={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="structure_verification";ev.status="En attente de vérification structure";}
 else if(stage==="structure_verification"){if(currentUser.role!=="structure_verifier"||currentUser.company_id!==ev.company_id||currentUser.department!==ev.department||ev.workflow_stage!=="structure_verification"||ev.declared_by_id===currentUser.id){toast("Vérification réservée au superviseur habilité de la structure.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_structure_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="qa_verification";ev.status="En attente de vérification AQ";}
 else if(stage==="qa_verification"){if(!isQA()||currentUser.company_id!==ev.company_id||ev.workflow_stage!=="qa_verification"){toast("Vérification finale réservée à l’Assurance qualité de l’entreprise.");return;}if(operation.inventory_kind){const stock=inventoryStock(operation.inventory_kind,operation.article_id),sign=inventorySign(operation.inventory_kind,operation.movement_type),qty=Number(operation.movement_quantity);if(sign===-1&&qty>stock){toast("Vérification AQ bloquée : stock insuffisant ("+inventoryFormat(stock)+" "+operation.article_unit+").");return;}operation.inventory_stock_before=stock;operation.inventory_stock_after=sign===0?qty:sign===2?stock:stock+qty*sign;operation.operation_data=operation.operation_data||{};operation.operation_data.inventory_stock_before=operation.inventory_stock_before;operation.operation_data.inventory_stock_after=operation.inventory_stock_after;const article=inventoryItems(operation.inventory_kind).find(x=>x.id===operation.article_id);if(article&&operation.movement_type==="Mise en quarantaine")article.status="En quarantaine";if(article&&operation.movement_type==="Libération")article.status="Disponible";if(article&&operation.movement_type==="Élimination")article.status="Éliminé";}ev.event_data=ev.event_data||{};ev.event_data.signature_qa_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="completed";ev.status="Vérifié AQ";}
 else return;
 audit("SIGN_BUSINESS_EVENT","operation_events",id,`Signature ${stage} – ${ev.operation_id}.`,null,{workflow_stage:ev.workflow_stage,status:ev.status});saveDB();refreshAll();toast("Signature de l’événement enregistrée localement.");
}
  async function createBusinessOperation(e){
 e.preventDefault();if(!isCollaborator()&&!isQA()){toast("Déclaration réservée aux collaborateurs et à l’Assurance qualité.");return;}const register=db.registers.find(r=>r.id===$("businessOperationRegister").value);if(!register||!register.active||!register.predefined_key){toast("Sélectionne un registre supplémentaire prédéfini et actif.");return;}if(!isAdmin()&&!canSeeDepartment(register.department,register.company_id,register.structure_id)){toast("Ce registre supplémentaire n’est pas attribué à ton périmètre d’habilitation.");return;}
 const values={};for(const field of register.fields||[]){const input=$("businessOperationFields").querySelector(`[data-field-key="${CSS.escape(field.key)}"]`);if(input){values[field.key]=field.type==="checkbox"?input.checked:input.value;if(field.required&&(values[field.key]===""||values[field.key]===false)){toast(`Le champ « ${field.label} » est obligatoire.`);return;}if(field.type==="datetime-local"&&values[field.key]){const dateValue=new Date(values[field.key]);if(Number.isNaN(+dateValue)){toast(`La date et l’heure du champ « ${field.label} » sont invalides.`);return;}values[field.key]=dateValue.toISOString();}}}
 const start=new Date($("businessOperationStart").value);if(Number.isNaN(+start)||start>new Date()){toast("Date de début invalide.");return;}
 const equipmentId=$("businessOperationEquipment").value||null,equipment=equipmentId?db.equipment.find(x=>x.id===equipmentId):null;if(register.requires_equipment&&(!equipment||equipment.company_id!==register.company_id||equipment.structure_id!==register.structure_id)){toast("Équipement obligatoire et doit appartenir à la structure du registre.");return;}
 const inventoryKind=inventoryKindForRegister(register),articleId=inventoryKind?$("businessArticleId")?.value:null,item=inventoryKind?inventoryItems(inventoryKind).find(x=>x.id===articleId):null;
 if(inventoryKind&&!item){toast("Sélectionne un article préalablement créé dans le catalogue.");return;}
 if(inventoryKind&&(!item.active||item.company_id!==register.company_id||item.structure_id!==register.structure_id)){toast("Article indisponible ou hors de la structure du registre.");return;}
 if(inventoryKind==="reagent"&&["Périmé","Éliminé"].includes(item.status)){toast("Ce réactif est périmé ou éliminé et ne peut plus faire l’objet d’un mouvement normal.");return;}
 if(inventoryKind==="reagent"&&item.status==="En quarantaine"&&values.movement_type!=="Libération"){toast("Ce réactif est en quarantaine : seule une opération de libération est autorisée.");return;}
 const movementQuantity=inventoryKind?Number(values.movement_quantity):null,movementType=inventoryKind?values.movement_type:null,sign=inventoryKind?inventorySign(inventoryKind,movementType):null,stockBefore=inventoryKind?inventoryStock(inventoryKind,articleId):null;
 if(inventoryKind&&(!Number.isFinite(movementQuantity)||movementQuantity<=0)){toast("La quantité mouvementée doit être strictement positive.");return;}
 if(inventoryKind&&sign===null){toast("Type de mouvement non reconnu.");return;}
 if(inventoryKind&&sign===-1&&movementQuantity>stockBefore){toast("Stock insuffisant : "+inventoryFormat(stockBefore)+" "+item.unit+" disponible(s).");return;}
 if(inventoryKind){values.article_id=articleId;values.article_code=item.code;values.article_designation=item.designation;values.article_unit=item.unit;values.inventory_stock_before=stockBefore;}
 const now=new Date(),id=localId(),code=nextOperationCode(now,register.company_id),entry={id,operation_code:code,register_id:register.id,type:register.name,record_mode:"B",register_fields_snapshot:register.fields||[],operation_data:values,...values,inventory_kind:inventoryKind,article_id:articleId,article_code:item?.code||"",article_designation:item?.designation||"",article_unit:item?.unit||"",inventory_stock_before:stockBefore,equipment_id:null,equipment_code:"",equipment_name:"",company_id:register.company_id,structure_id:register.structure_id,department:register.department,description:$("businessOperationDescription").value.trim(),operation_start_at:start.toISOString(),performed_at:start.toISOString(),declaration_at:now.toISOString(),system_entered_at:now.toISOString(),created_at:now.toISOString(),realizer_name:currentUser.full_name,created_by_name:currentUser.full_name,created_by_id:currentUser.id,status:"Brouillon",workflow_stage:"realization"};
 db.entries.unshift(entry);const ev={id:localId(),operation_id:id,company_id:entry.company_id,department:entry.department,event_type:"start",event_at:start.toISOString(),declared_at:now.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,workflow_stage:"realization",status:"Brouillon",event_data:{...values,description:entry.description},created_at:now.toISOString()};db.operation_events.push(ev);recomputeBusinessOperationStatus(entry);audit("CREATE_BUSINESS_OPERATION","entries",id,`Déclaration de registre supplémentaire ${code} – ${register.name}.`,null,{...entry});saveDB();$("businessOperationDialog").close();e.target.reset();refreshAll();toast("Déclaration de registre supplémentaire créée localement.");
}
  function openBusinessOperationDialog(){
    const regs=availableBusinessRegisters();
    if(!regs.length){toast("Aucun registre supplémentaire n’est activé pour ta structure.");return;}
    $("businessOperationRegister").innerHTML=regs.map(r=>`<option value="${esc(r.id)}">${esc(r.name)} – ${esc(r.department)} (Mode ${r.record_mode})</option>`).join("");
    const active=regs.find(r=>r.id===window.activeBusinessRegisterTab);if(active)$("businessOperationRegister").value=active.id;
    $("businessOperationStart").value=toLocalInputValue(new Date());renderBusinessOperationFields();$("businessOperationDialog").showModal();
  }
  function renderBusinessOperationFields(){
    const r=db.registers.find(x=>x.id===$("businessOperationRegister").value);if(!r)return;
    const equipmentField=$("businessOperationEquipmentField");equipmentField.classList.toggle("hidden",!r.requires_equipment);
    const equipmentOptions=visibleEquipment().filter(eq=>eq.company_id===r.company_id&&eq.structure_id===r.structure_id);
    $("businessOperationEquipment").innerHTML='<option value="">Sélectionner un équipement</option>'+equipmentOptions.map(eq=>'<option value="'+esc(eq.id)+'">'+esc(eq.code)+' – '+esc(eq.name)+'</option>').join("");
    $("businessOperationEquipment").required=!!r.requires_equipment;
    const inventoryKind=inventoryKindForRegister(r);
    const catalog=inventoryKind?inventoryItems(inventoryKind).filter(x=>x.active!==false&&x.company_id===r.company_id&&x.structure_id===r.structure_id):[];
    const articleField=inventoryKind?'<label>'+(inventoryKind==="reagent"?"Réactif":"Pièce de rechange")+' *<select id="businessArticleId" required><option value="">Sélectionner…</option>'+catalog.map(x=>'<option value="'+esc(x.id)+'">'+esc(x.code)+' – '+esc(x.designation)+' · '+esc(inventoryFormat(inventoryStock(inventoryKind,x.id)))+' '+esc(x.unit)+'</option>').join("")+'</select></label><label>Unité de gestion<input id="businessArticleUnit" readonly></label>':"";
    const fields=(r.fields||[]).map(f=>{
      const req=f.required?"required":"",id="businessField_"+f.key,base='id="'+id+'" data-field-key="'+esc(f.key)+'" '+req;
      let input=f.type==="textarea"?'<textarea '+base+' rows="2"></textarea>':f.type==="select"?'<select '+base+'><option value="">Sélectionner…</option>'+(f.options||[]).map(o=>'<option>'+esc(o)+'</option>').join("")+'</select>':f.type==="checkbox"?'<input '+base+' type="checkbox">':'<input '+base+' type="'+(f.type==="datetime-local"?"datetime-local":f.type)+'" '+req+'>';
      return '<label>'+esc(f.label)+(f.required?" *":"")+input+'</label>';
    }).join("");
    $("businessOperationFields").innerHTML=articleField+fields;
    if(inventoryKind){const select=$("businessArticleId"),unit=$("businessArticleUnit");select?.addEventListener("change",()=>{const item=catalog.find(x=>x.id===select.value);if(unit)unit.value=item?.unit||"";});const quantity=$("businessOperationFields").querySelector('[data-field-key="movement_quantity"]');if(quantity){quantity.min="0.000001";quantity.step="any";}}
  }
  // Catalogues et ledger de stock des réactifs / pièces de rechange.
  function inventoryKindForRegister(register){return register?.predefined_key==="reagent_tracking"?"reagent":register?.predefined_key==="spare_parts_tracking"?"spare":null;}
  function inventoryItems(kind){db.reagents=Array.isArray(db.reagents)?db.reagents:[];db.spare_parts=Array.isArray(db.spare_parts)?db.spare_parts:[];return kind==="reagent"?db.reagents:db.spare_parts;}
  function inventorySign(kind,type){
    if(["Réception","Retour de consommation","Retour de pièce non utilisée","Transfert entrant","Ajustement positif"].includes(type))return 1;
    if(["Mise en quarantaine","Libération"].includes(type))return 2;
    if(kind==="reagent"&&["Consommation","Transfert sortant","Ajustement négatif","Élimination"].includes(type))return -1;
    if(kind==="spare"&&["Sortie pour intervention","Installation sur équipement","Transfert sortant","Ajustement négatif","Mise au rebut"].includes(type))return -1;
    if(type==="Inventaire")return 0;return null;
  }
  function inventoryStock(kind,id){
    const item=inventoryItems(kind).find(x=>x.id===id);if(!item)return 0;
    let stock=Number(item.opening_quantity)||0;
    for(const op of db.entries||[]){
      if(op.inventory_kind!==kind||op.article_id!==id||op.status!=="Vérifiée AQ")continue;
      const sign=inventorySign(kind,op.movement_type),qty=Number(op.movement_quantity)||0;
      if(sign===0)stock=qty;else if(sign===1||sign===-1)stock+=qty*sign;
    }
    return stock;
  }
  function inventoryFormat(n){return Number(n||0).toLocaleString("fr-FR",{maximumFractionDigits:6});}
  function renderInventoryCatalog(tab){
    const host=$("businessOperationsPanel");if(!host)return;
    let panel=$("inventoryCatalogPanel");
    if(!panel){panel=document.createElement("div");panel.id="inventoryCatalogPanel";panel.className="panel";host.insertBefore(panel,$("businessOperationsTable"));}
    const kind=tab==="catalog:reagent"?"reagent":tab==="catalog:spare"?"spare":null;
    if(!kind){panel.classList.add("hidden");return;}
    panel.classList.remove("hidden");
    const title=kind==="reagent"?"Catalogue des réactifs":"Catalogue des pièces de rechange";
    const rows=inventoryItems(kind).filter(x=>isAdmin()||(x.company_id===currentUser?.company_id&&canSeeDepartment(x.department,x.company_id,x.structure_id)));
    panel.innerHTML='<div class="panel-head"><div><h3>'+title+'</h3><p>Créer et gérer les articles avant de déclarer leurs mouvements. L’unité est fixée dans la fiche et reprise automatiquement dans les déclarations.</p></div><button type="button" class="primary" id="addInventoryArticle">+ Ajouter un article</button></div>'+
      (rows.length?'<div class="table-wrap"><table><thead><tr><th>Code</th><th>Désignation</th><th>Référence / lot</th><th>Unité</th><th>Stock initial</th><th>Stock restant</th><th>Structure</th><th>Statut</th><th>Action</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+esc(x.code)+'</td><td>'+esc(x.designation)+'</td><td>'+esc(x.reference||"—")+'</td><td>'+esc(x.unit)+'</td><td>'+esc(inventoryFormat(x.opening_quantity))+'</td><td><b>'+esc(inventoryFormat(inventoryStock(kind,x.id)))+'</b></td><td>'+esc(x.department)+'</td><td>'+esc(x.status||"Disponible")+'</td><td><button type="button" class="action-btn" data-inventory-edit="'+esc(x.id)+'">Modifier</button></td></tr>').join("")+'</tbody></table></div>':'<div class="empty">Aucun article créé dans ce catalogue.</div>');
    $("addInventoryArticle").onclick=()=>createInventoryArticle(kind);
    panel.querySelectorAll("[data-inventory-edit]").forEach(b=>b.onclick=()=>editInventoryArticle(kind,b.dataset.inventoryEdit));
  }
  function createInventoryArticle(kind){
    if(!(isAdmin()||isModerator())){toast("Création du catalogue réservée à l’administration ou au modérateur entreprise.");return;}
    let dialog=$("inventoryArticleDialog");
    if(!dialog){
      dialog=document.createElement("dialog");
      dialog.id="inventoryArticleDialog";
      dialog.className="app-dialog";
      dialog.style.cssText="width:min(760px,calc(100vw - 32px));max-width:760px;border:1px solid #d8e1e8;border-radius:14px;padding:0;box-shadow:0 24px 70px rgba(15,35,50,.28);";
      document.body.appendChild(dialog);
    }
    const companies=db.companies||[];
    const companyId=isAdmin()?($("registerAdminCompany")?.value||currentUser.company_id):currentUser.company_id;
    const structures=(db.structures||[]).filter(s=>s.company_id===companyId&&s.active!==false);
    const currentStructure=isAdmin()?($("registerAdminStructure")?.value||currentUser.structure_id):currentUser.structure_id;
    const title=kind==="reagent"?"Créer un réactif":"Créer une pièce de rechange";
    const structureField=isAdmin()||isModerator()
      ? '<label class="inventory-dialog-field">Structure *<select name="structure_id" required><option value="">Sélectionner une structure</option>'+structures.map(s=>'<option value="'+esc(s.id)+'" '+(s.id===currentStructure?"selected":"")+'>'+esc(s.name)+'</option>').join("")+'</select></label>'
      : "";
    dialog.innerHTML='<style>.inventory-dialog-form{margin:0;color:var(--text,#203446)}.inventory-dialog-head{display:flex;justify-content:space-between;gap:18px;align-items:flex-start;padding:22px 26px;border-bottom:1px solid #e4eaf0;background:#f8fafc}.inventory-dialog-kicker{font-size:10px;font-weight:800;letter-spacing:.12em;color:#39758a}.inventory-dialog-head h2{margin:7px 0 5px;font-size:21px}.inventory-dialog-head p{margin:0;color:#687987;font-size:13px}.inventory-dialog-close{border:0;background:#eaf0f4;border-radius:9px;width:34px;height:34px;font-size:23px;cursor:pointer}.inventory-dialog-body{padding:24px 26px}.inventory-dialog-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}.inventory-dialog-field{display:flex;flex-direction:column;gap:7px;font-size:13px;font-weight:650}.inventory-dialog-field input,.inventory-dialog-field select{width:100%;min-height:42px;padding:9px 11px;border:1px solid #cbd6df;border-radius:8px;background:#fff;color:#203446;font:inherit}.inventory-dialog-field input:focus,.inventory-dialog-field select:focus{outline:2px solid #8fc4d4;outline-offset:1px}.inventory-dialog-field small{font-size:11px;font-weight:400;color:#71818e}.inventory-dialog-wide{grid-column:1/-1}.inventory-dialog-actions{display:flex;justify-content:flex-end;gap:10px;padding:16px 26px;border-top:1px solid #e4eaf0;background:#fafbfd}@media(max-width:560px){.inventory-dialog-grid{grid-template-columns:1fr}.inventory-dialog-wide{grid-column:auto}.inventory-dialog-head,.inventory-dialog-body{padding:18px}}</style><form id="inventoryArticleForm" method="dialog" class="inventory-dialog-form">'+
      '<header class="inventory-dialog-head"><div><span class="inventory-dialog-kicker">CATALOGUE · '+(kind==="reagent"?"RÉACTIFS":"PIÈCES DE RECHANGE")+'</span><h2>'+title+'</h2><p>Renseigne les informations de référence et le stock initial de l’article.</p></div><button type="button" class="inventory-dialog-close" aria-label="Fermer">×</button></header>'+
      '<div class="inventory-dialog-body"><div class="inventory-dialog-grid">'+
      '<label class="inventory-dialog-field inventory-dialog-wide">Désignation de l’article *<input name="designation" type="text" maxlength="180" required placeholder="Saisir la désignation"></label>'+
      '<label class="inventory-dialog-field">Référence / numéro de lot<input name="reference" type="text" maxlength="120" placeholder="Référence ou lot"></label>'+
      '<label class="inventory-dialog-field">Unité de gestion *<select name="unit" required><option value="">Sélectionner une unité</option>'+["L","mL","µL","kg","g","mg","µg","pièce","unité","boîte","flacon","sachet","rouleau","mètre"].map(u=>'<option value="'+u+'">'+u+'</option>').join("")+'</select><small>L’unité sera reprise automatiquement dans les mouvements.</small></label>'+
      '<label class="inventory-dialog-field">Quantité initiale *<input name="opening_quantity" type="number" min="0" step="any" value="0" required><small>Le stock sera calculé à partir de cette quantité et des mouvements validés AQ.</small></label>'+
      structureField+
      '</div></div><footer class="inventory-dialog-actions"><button type="button" class="secondary" data-inventory-cancel>Annuler</button><button type="submit" class="primary">Créer l’article</button></footer></form>';
    const close=()=>{if(dialog.open)dialog.close();};
    dialog.querySelector(".inventory-dialog-close").onclick=close;
    dialog.querySelector("[data-inventory-cancel]").onclick=close;
    dialog.addEventListener("click",event=>{if(event.target===dialog)close();},{once:true});
    dialog.querySelector("#inventoryArticleForm").addEventListener("submit",event=>{
      event.preventDefault();
      const form=event.currentTarget,fd=new FormData(form);
      const designation=String(fd.get("designation")||"").trim();
      const reference=String(fd.get("reference")||"").trim();
      const unit=String(fd.get("unit")||"").trim();
      const opening=Number(fd.get("opening_quantity"));
      const structureId=String(fd.get("structure_id")||currentStructure||"");
      const structure=(db.structures||[]).find(s=>s.id===structureId&&s.company_id===companyId&&s.active!==false);
      if(!designation||!unit||!Number.isFinite(opening)||opening<0){toast("Vérifie les champs obligatoires et la quantité initiale.");return;}
      if(!structure){toast("Sélectionne une structure active valide.");return;}
      const item={id:localId(),code:nextReadableReference(kind==="reagent"?"REA":"PDR"),designation,reference,unit,opening_quantity:opening,company_id:companyId,structure_id:structureId,department:structure.name,status:"Disponible",active:true,created_at:new Date().toISOString(),created_by_id:currentUser.id,created_by_name:currentUser.full_name};
      inventoryItems(kind).push(item);
      audit("CREATE_INVENTORY_ARTICLE",kind==="reagent"?"reagents":"spare_parts",item.id,"Création de l’article "+item.code+".",null,item);
      saveDB();close();renderBusinessRegisters();toast("Article créé dans le catalogue.");
    });
    dialog.showModal();
  }
  function editInventoryArticle(kind,id){
    if(!(isAdmin()||isModerator())){toast("Modification réservée à l’administration ou au modérateur entreprise.");return;}
    const item=inventoryItems(kind).find(x=>x.id===id);if(!item)return;
    const designation=prompt("Désignation :",item.designation);if(designation===null)return;
    const reference=prompt("Référence / lot :",item.reference||"");if(reference===null)return;
    const unit=prompt("Unité de gestion :",item.unit);if(unit===null)return;
    if(unit.trim()!==item.unit&&(db.entries||[]).some(op=>op.inventory_kind===kind&&op.article_id===id)){toast("Unité non modifiable après le premier mouvement : une conversion contrôlée et tracée est nécessaire.");return;}
    const old={designation:item.designation,reference:item.reference,unit:item.unit};
    item.designation=designation.trim()||item.designation;item.reference=reference.trim();item.unit=unit.trim()||item.unit;
    audit("UPDATE_INVENTORY_ARTICLE",kind==="reagent"?"reagents":"spare_parts",id,"Modification de la fiche article.",old,{designation:item.designation,reference:item.reference,unit:item.unit});saveDB();renderBusinessRegisters();toast("Fiche article modifiée.");
  }

  function exportBusinessCsv(){
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id));
    const rows=[];
    for(const op of ops){
      const events=db.operation_events.filter(e=>e.operation_id===op.id);
      {
        const end=events.find(e=>e.event_type==="end");
        rows.push([op.operation_code,op.type,op.department,"Mode B","Opération complète",op.operation_start_at,end?.event_at||"",op.realizer_name,`${op.status} / Fin : ${end?.status||"Non déclarée"}`,JSON.stringify({...op.operation_data,start_event_data:events.find(e=>e.event_type==="start")?.event_data||{},end_event_data:end?.event_data||{},end_event_declared_by:end?.declared_by_name||"",end_event_declared_at:end?.declared_at||"",end_event_status:end?.status||"Non déclarée"})]);
      }
    }
    const header=["Code","Registre","Structure","Mode","Événement","Début / date événement","Fin","Déclarant / réalisateur","Statut","Données"];
    const data=[header,...rows].map(row=>row.map(csvEscape).join(";")).join("\\r\
");
    download(`registres_supplementaires_${new Date().toISOString().slice(0,10)}.csv`,"\\ufeff"+data,"text/csv;charset=utf-8");
    audit("EXPORT_BUSINESS_REGISTERS","register_definitions","all",`Export des registres métier : ${rows.length} ligne(s), modes A/B`);
  }
  function exportBusinessPdf(){
    const ops=window.businessScopeRows(db.entries.filter(x=>x.register_id)),rows=[];
    for(const op of ops){const events=db.operation_events.filter(e=>e.operation_id===op.id);{const end=events.find(e=>e.event_type==="end");rows.push({code:op.operation_code,name:op.type,structure:op.department,mode:"B",event:"Opération complète",date:op.operation_start_at,end:end?.event_at||"",status:`${op.status} / Fin : ${end?.status||"Non déclarée"}`,data:{...op.operation_data,start_event_data:events.find(e=>e.event_type==="start")?.event_data||{},end_event_data:end?.event_data||{},end_event_declared_by:end?.declared_by_name||"",end_event_declared_at:end?.declared_at||"",end_event_status:end?.status||"Non déclarée"}});}}
    const w=window.open("","_blank");if(!w){toast("Autorise les fenêtres contextuelles pour générer le PDF.");return;}
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Registres supplémentaires</title><style>@page{size:A4 landscape;margin:10mm}body{font:10px Arial;color:#203040}h1{font-size:18px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #ccd5dd;padding:5px;text-align:left;vertical-align:top}th{background:#eaf0f5}</style></head><body><h1>QUALEXA E-Logbook – Registres supplémentaires</h1><p>Exporté le ${esc(fmt(new Date()))} · ${rows.length} ligne(s)</p><table><thead><tr><th>Code</th><th>Registre</th><th>Structure</th><th>Mode</th><th>Événement</th><th>Date début / événement</th><th>Fin</th><th>Statut</th><th>Données</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.code)}</td><td>${esc(r.name)}</td><td>${esc(r.structure)}</td><td>${r.mode}</td><td>${esc(r.event)}</td><td>${esc(fmt(r.date))}</td><td>${esc(r.end?fmt(r.end):"—")}</td><td>${esc(r.status)}</td><td>${esc(JSON.stringify(r.data))}</td></tr>`).join("")}</tbody></table><script>window.onload=()=>window.print();</script></body></html>`);
    w.document.close();audit("EXPORT_BUSINESS_REGISTERS_PDF","register_definitions","all",`PDF registres métier : ${rows.length} ligne(s)`);
  }


function showBusinessDetail(id){
 const op=db.entries.find(x=>x.id===id);if(!op||!canSeeEntry(op)){toast("Cette déclaration n’est pas accessible dans ton périmètre.");return;}
 const register=(db.registers||[]).find(r=>r.id===op.register_id),events=(db.operation_events||[]).filter(e=>e.operation_id===op.id).sort((a,b)=>new Date(a.created_at||a.event_at)-new Date(b.created_at||b.event_at));
 const meta=(label,value)=>'<div class="detail-item"><span>'+esc(label)+'</span><b>'+esc(value??"—")+'</b></div>';
 const fields=(op.inventory_kind?[meta("Article",op.article_code+" – "+op.article_designation),meta("Unité",op.article_unit),meta("Stock avant",inventoryFormat(op.inventory_stock_before)+" "+op.article_unit),meta("Stock après mouvement",inventoryFormat(op.inventory_stock_after??inventoryStock(op.inventory_kind,op.article_id))+" "+op.article_unit)]:[]).concat((op.register_fields_snapshot||register?.fields||[]).map(f=>meta(f.label,op[f.key]))).join("");
 const eventsHtml=events.map(ev=>'<section class="detail-section"><h4>'+esc(ev.event_type==="end"?"Déclaration de fin":"Déclaration")+'</h4><div class="detail-grid">'+meta("Date",fmt(ev.event_at||ev.created_at))+meta("Déclaré par",ev.declared_by_name)+meta("Statut",ev.status)+meta("Vérification structure",ev.event_data?.signature_structure_verification?.signer_name||"En attente")+meta("Vérification AQ",ev.event_data?.signature_qa_verification?.signer_name||"En attente")+'</div></section>').join("");
 $("detailContent").innerHTML='<section class="detail-section"><h4>Identification</h4><div class="detail-grid">'+meta("Référence",op.operation_code)+meta("Registre",register?.name||op.type)+meta("Entreprise",companyName(op.company_id))+meta("Structure",op.department)+meta("Date de déclaration",fmt(op.declaration_at||op.operation_start_at))+meta("Début",fmt(op.operation_start_at))+meta("Fin",fmt(op.operation_end_at))+meta("Déclarant",op.realizer_name||op.created_by_name)+meta("Statut",op.status)+'</div></section><section class="detail-section"><h4>Données du registre</h4><div class="detail-grid">'+fields+'</div></section><section class="detail-section"><h4>Description et observations</h4><div class="detail-grid">'+meta("Description",op.description)+meta("Observation",op.observation)+'</div></section>'+eventsHtml;
 $("detailActions").innerHTML='<button type="button" class="primary" id="businessDetailPrint">Imprimer / enregistrer en PDF</button>';
 $("businessDetailPrint").onclick=()=>printBusinessDetail(op.id);const dialog=$("detailDialog");if(dialog&&!dialog.open)dialog.showModal();
}
function printBusinessDetail(id){
 const op=db.entries.find(x=>x.id===id);if(!op||!canSeeEntry(op))return;const content=$("detailContent")?.innerHTML||"",w=window.open("","_blank");
 if(!w){toast("Autorise les fenêtres contextuelles pour imprimer ou enregistrer en PDF.");return;}
 w.document.write('<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Déclaration '+esc(op.operation_code||"")+'</title><style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:11px Arial,sans-serif;color:#203446;margin:0}header{border-bottom:3px solid #24556c;padding-bottom:12px;margin-bottom:18px}header h1{font-size:20px;margin:0 0 5px;color:#15394e}header p{font-size:10px;color:#617585;margin:0}.detail-section{border:1px solid #dce5eb;border-radius:7px;padding:12px;margin:0 0 12px;break-inside:avoid}.detail-section h4{font-size:13px;color:#1c6175;margin:0 0 9px}.detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.detail-item{background:#f5f8fa;border-radius:5px;padding:8px;min-width:0;overflow-wrap:anywhere}.detail-item span{display:block;color:#647887;font-size:9px;margin-bottom:4px}.detail-item b,.detail-item p{font-size:11px;line-height:1.45;white-space:pre-wrap;margin:0}.footer{margin-top:20px;border-top:1px solid #dce5eb;padding-top:8px;font-size:9px;color:#647887}@media print{body{print-color-adjust:exact;-webkit-print-color-adjust:exact}}</style></head><body><header><h1>QUALEXA · E-Logbook GMP</h1><p>Fiche de déclaration · '+esc(op.operation_code||"—")+' · Édité le '+esc(fmt(new Date()))+' · Édité par '+esc(currentUser?.full_name||"—")+'</p></header>'+content+'<div class="footer">Copie imprimée de la déclaration enregistrée dans QUALEXA E-Logbook GMP. Cette impression ne remplace pas l’enregistrement électronique ni son audit trail.</div><script>window.onload=()=>setTimeout(()=>window.print(),250);</script></body></html>');
 w.document.close();audit("EXPORT_PDF_DETAIL","entries",op.id,"Impression / export PDF du détail de "+(op.operation_code||op.id)+".");
}
