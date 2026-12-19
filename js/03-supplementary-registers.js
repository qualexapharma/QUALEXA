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
  function predefinedRegisterIsActive(register){
    return !!register && register.active===true && register.display_status!=="disabled";
  }
  function availableBusinessRegisters(){
    return (db.registers||[]).filter(r=>r.predefined_key&&predefinedRegisterIsActive(r)&&r.display_status!=="hidden"&&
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
    const choices=PREDEFINED_REGISTERS.map(t=>{
      const r=db.registers.find(x=>x.predefined_key===t.key&&x.company_id===companyId&&x.structure_id===structureId);
      const enabled=predefinedRegisterIsActive(r);
      return '<label class="register-choice"><input type="checkbox" data-register-toggle="'+esc(r?.id||"")+'" '+(enabled?'checked':'')+' '+(!r?'disabled':'')+'><span><b>'+esc(t.name)+'</b><small>'+esc(t.description||"")+'</small><small class="register-choice-state">'+(enabled?'✓ Activé et affiché':'Non activé')+'</small></span></label>';
    }).join("");
    host.insertAdjacentHTML("beforeend",selected?'<div class="register-choice-grid">'+choices+'</div>':'<div class="empty">Aucune structure active pour cette entreprise.</div>');
    if($("registerAdminCompany"))$("registerAdminCompany").onchange=()=>renderPredefinedRegisterAdmin();
    if($("registerAdminStructure"))$("registerAdminStructure").onchange=()=>renderPredefinedRegisterAdmin();
    host.querySelectorAll("[data-register-toggle]").forEach(input=>input.addEventListener("change",()=>{if(!isAdmin())return;const r=db.registers.find(x=>x.id===input.dataset.registerToggle);if(!r)return;const old={active:r.active,display_status:r.display_status||"displayed"};r.active=input.checked;r.display_status=input.checked?"displayed":"disabled";audit("CONFIGURE_REGISTER","register_definitions",r.id,(r.active?"Activation":"Désactivation")+" du registre "+r.name+" pour "+companyName(r.company_id)+" / "+r.department+".",old,{active:r.active,display_status:r.display_status});saveDB();renderBusinessRegisters();toast("Configuration du registre enregistrée.");}));
  }

  function renderBusinessRegisters(){
    // Le menu latéral est indépendant du panneau d’administration des registres.
    ensurePredefinedRegisters();
    renderPredefinedRegisterAdmin();
    const registers=availableBusinessRegisters();
    const navHost=$("sidebarRegisterNav");
    const tabs=[{id:"main",label:"Registre principal",icon:"▤"},...registers.map(r=>({id:r.id,label:r.name+(isAdmin()?" — "+companyName(r.company_id)+" / "+r.department:""),icon:"▣"}))];
    if(!tabs.some(t=>t.id===window.activeBusinessRegisterTab))window.activeBusinessRegisterTab="main";
    if(navHost){
      navHost.innerHTML=tabs.map(t=>'<button type="button" class="nav-btn register-nav-btn '+(t.id===window.activeBusinessRegisterTab?'active':'')+'" data-page="entries" data-register-nav="'+esc(t.id)+'" title="'+esc(t.label)+'" aria-label="'+esc(t.label)+'"><span class="nav-icon">'+t.icon+'</span><span class="nav-label">'+esc(t.label)+'</span></button>').join("");
      navHost.querySelectorAll("[data-register-nav]").forEach(btn=>btn.onclick=()=>{window.activeBusinessRegisterTab=btn.dataset.registerNav;page("entries");renderBusinessRegisters();});
    }
    const mainActive=window.activeBusinessRegisterTab==="main";
    $("entriesTable")?.closest(".panel")?.classList.toggle("hidden",!mainActive);
    $("businessOperationsPanel")?.classList.toggle("hidden",mainActive);
    $("addEntryBtn")?.classList.toggle("hidden",!mainActive||(!isCollaborator()&&!isQA())||(isQA()&&!visibleEquipment().length));
    $("newBusinessOperationBtn")?.classList.toggle("hidden",mainActive);
    const activeRegister=registers.find(r=>r.id===window.activeBusinessRegisterTab);
    if($("businessOperationsTitle"))$("businessOperationsTitle").textContent=activeRegister?activeRegister.name:"Registre complémentaire";
    if($("businessOperationsDescription"))$("businessOperationsDescription").textContent=activeRegister?activeRegister.description||"Registre complémentaire":"Déclarations configurées pour votre entreprise et votre structure.";
    if(!$("entriesPage")?.classList.contains("hidden"))$("pageTitle").textContent=activeRegister?activeRegister.name:"Registre principal";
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
    if(!fields.length)return '<span class="muted">—</span>';
    return fields.map(f=>{
      const value=op[f.key];
      const display=f.type==="checkbox"?(value?"Oui":"Non"):f.type==="datetime-local"?(value?fmt(value):"—"):(value===null||value===undefined||value===""?"—":String(value));
      return `<div><b>${esc(f.label)} :</b> ${esc(display)}</div>`;
    }).join("");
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
 else if(stage==="qa_verification"){if(!isQA()||currentUser.company_id!==ev.company_id||ev.workflow_stage!=="qa_verification"){toast("Vérification finale réservée à l’Assurance qualité de l’entreprise.");return;}ev.event_data=ev.event_data||{};ev.event_data.signature_qa_verification={signer_id:currentUser.id,signer_name:currentUser.full_name,signed_at:now,comment};ev.workflow_stage="completed";ev.status="Vérifié AQ";}
 else return;
 audit("SIGN_BUSINESS_EVENT","operation_events",id,`Signature ${stage} – ${ev.operation_id}.`,null,{workflow_stage:ev.workflow_stage,status:ev.status});saveDB();refreshAll();toast("Signature de l’événement enregistrée localement.");
}
  async function createBusinessOperation(e){
 e.preventDefault();if(!isCollaborator()&&!isQA()){toast("Déclaration réservée aux collaborateurs et à l’Assurance qualité.");return;}const register=db.registers.find(r=>r.id===$("businessOperationRegister").value);if(!register||!register.active||!register.predefined_key){toast("Sélectionne un registre supplémentaire prédéfini et actif.");return;}if(!isAdmin()&&!canSeeDepartment(register.department,register.company_id,register.structure_id)){toast("Ce registre supplémentaire n’est pas attribué à ton périmètre d’habilitation.");return;}
 const values={};for(const field of register.fields||[]){const input=$("businessOperationFields").querySelector(`[data-field-key="${CSS.escape(field.key)}"]`);if(input){values[field.key]=field.type==="checkbox"?input.checked:input.value;if(field.required&&(values[field.key]===""||values[field.key]===false)){toast(`Le champ « ${field.label} » est obligatoire.`);return;}if(field.type==="datetime-local"&&values[field.key]){const dateValue=new Date(values[field.key]);if(Number.isNaN(+dateValue)){toast(`La date et l’heure du champ « ${field.label} » sont invalides.`);return;}values[field.key]=dateValue.toISOString();}}}
 const start=new Date($("businessOperationStart").value);if(Number.isNaN(+start)||start>new Date()){toast("Date de début invalide.");return;}
 const equipmentId=$("businessOperationEquipment").value||null,equipment=equipmentId?db.equipment.find(x=>x.id===equipmentId):null;if(register.requires_equipment&&(!equipment||equipment.company_id!==register.company_id||equipment.structure_id!==register.structure_id)){toast("Équipement obligatoire et doit appartenir à la structure du registre.");return;}
 const now=new Date(),id=localId(),code=nextOperationCode(now,register.company_id),entry={id,operation_code:code,register_id:register.id,type:register.name,record_mode:"B",register_fields_snapshot:register.fields||[],operation_data:values,...values,equipment_id:equipmentId,equipment_code:equipment?.code||"",equipment_name:equipment?.name||"",equipment:equipment||null,company_id:register.company_id,structure_id:register.structure_id,department:register.department,description:$("businessOperationDescription").value.trim(),operation_start_at:start.toISOString(),performed_at:start.toISOString(),declaration_at:now.toISOString(),system_entered_at:now.toISOString(),created_at:now.toISOString(),realizer_name:currentUser.full_name,created_by_name:currentUser.full_name,created_by_id:currentUser.id,status:"Brouillon",workflow_stage:"realization"};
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


function showBusinessDetail(id){
 const op=db.entries.find(x=>x.id===id);if(!op||!canSeeEntry(op)){toast("Cette déclaration n’est pas accessible dans ton périmètre.");return;}
 const register=(db.registers||[]).find(r=>r.id===op.register_id),events=(db.operation_events||[]).filter(e=>e.operation_id===op.id).sort((a,b)=>new Date(a.created_at||a.event_at)-new Date(b.created_at||b.event_at));
 const meta=(label,value)=>'<div class="detail-item"><span>'+esc(label)+'</span><b>'+esc(value??"—")+'</b></div>';
 const fields=(op.register_fields_snapshot||register?.fields||[]).map(f=>meta(f.label,op[f.key])).join("");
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
