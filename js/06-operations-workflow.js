/* Opérations : équipements, saisie, signatures, vérifications et annulations. */

  // Conserve le contexte de création rapide afin de sélectionner la fiche dès son enregistrement.
  let pendingQuickAdd=null;
  // Lance une création depuis la déclaration après contrôle du droit de gestion du référentiel.
  function openQuickAddFromEntry(kind,query){
    const value=String(query||"").trim();if(!value)return;
    if(!(isAdmin()||isModerator())){toast("La création d’une fiche depuis la déclaration nécessite un droit de gestion du référentiel.");return;}
    pendingQuickAdd={kind,query:value};
    if(kind==="equipment")openEquipmentDialog(null,value);else openProductDialog(null,value);
  }
  // Sélectionne automatiquement la fiche créée dans la déclaration encore ouverte.
  function completeQuickAdd(kind,record){
    if(!pendingQuickAdd||pendingQuickAdd.kind!==kind||!record)return;
    fillOptions();
    if(kind==="equipment"){
      $("entryEquipmentNotRequired").checked=false;$("entryEquipment").disabled=false;$("entryEquipment").value=record.id;
      $("entryEquipmentSearch").value=`${record.code} – ${record.name}`;$("addEquipmentFromEntry").classList.add("hidden");
      // Évite de conserver un produit sélectionné pour une autre entreprise après le changement d'équipement.
      const selectedProduct=db.products.find(product=>product.id===$("entryProduct").value&&product.company_id===record.company_id&&product.active!==false);
      if(!selectedProduct){$("entryProduct").value="";$("entryProductSearch").value="";}
      syncEntryDepartment();refreshPreviousProductPreview();
    }else{
      $("entryProductNotRequired").checked=false;$("entryProduct").disabled=false;$("entryProduct").value=record.id;
      $("entryProductSearch").value=`${record.code} – ${record.commercial_name}`;$("addProductFromEntry").classList.add("hidden");
    }
    pendingQuickAdd=null;
  }

  // Ouvre la fiche produit intégrée au registre principal, avec le même périmètre entreprise que les équipements.
  function openProductDialog(id=null,quickName=""){
    const existing=id?db.products.find(product=>product.id===id):null;
    if(id&&!existing){toast("Produit introuvable.");return;}
    if(!(isAdmin()||isModerator())){toast("Ajout et modification réservés au modérateur entreprise ou à l’administrateur.");return;}
    if(existing&&isModerator()&&existing.company_id!==currentUser.company_id){toast("Produit hors du périmètre de votre entreprise.");return;}
    const form=$("productForm");
    form.querySelector('input[name="id"]')?.remove();
    form.querySelector('input[name="company_id"][type="hidden"]')?.remove();
    form.reset();
    fillOptions();
    $("productDialogTitle").textContent=existing?"Modifier un produit":"Ajouter un produit";
    if(existing){
      const hiddenId=document.createElement("input");
      hiddenId.type="hidden";hiddenId.name="id";hiddenId.value=existing.id;form.appendChild(hiddenId);
      $("productCompanySelect").value=existing.company_id;
      for(const name of ["code","commercial_name","dci","pharmaceutical_form"])form.elements[name].value=existing[name]||"";
    }else{
      $("productCompanySelect").value=isAdmin()?($("productCompanySelect").value||db.companies[0]?.id||""):currentUser.company_id;
      const declarationEquipment=db.equipment.find(item=>item.id===$("entryEquipment")?.value);
      if(quickName&&isAdmin()&&declarationEquipment)$("productCompanySelect").value=declarationEquipment.company_id;
      if(quickName){form.elements.code.value=quickName;form.elements.commercial_name.value=quickName;}
    }
    $("productCompanySelect").disabled=!isAdmin();
    $("productCompanyField").classList.toggle("hidden",!isAdmin());
    if(!isAdmin()){
      const hiddenCompany=document.createElement("input");
      hiddenCompany.type="hidden";hiddenCompany.name="company_id";hiddenCompany.value=existing?.company_id||currentUser.company_id;form.appendChild(hiddenCompany);
    }
    $("productDialog").showModal();
  }
  // Valide et enregistre une fiche produit sans modifier les équipements ni les déclarations historiques.
  function saveProduct(event){
    event.preventDefault();
    const form=event.target,data=Object.fromEntries(new FormData(form).entries());
    const existing=data.id?db.products.find(product=>product.id===data.id):null;
    for(const key of ["code","commercial_name","dci","pharmaceutical_form"])data[key]=String(data[key]||"").trim();
    data.company_id=existing?.company_id||(isAdmin()?data.company_id:currentUser?.company_id);
    if(!(isAdmin()||isModerator())){toast("Droit de gestion des produits insuffisant.");return;}
    if(isModerator()&&data.company_id!==currentUser.company_id){toast("Le modérateur est limité à son entreprise.");return;}
    if(!data.code||!data.commercial_name||!data.dci||!data.pharmaceutical_form||!data.company_id){toast("Renseigne le code produit, le nom commercial, la DCI et la forme pharmaceutique.");return;}
    if(existing&&existing.code!==data.code){toast("Le code produit est immuable après création.");return;}
    if(!db.companies.some(company=>company.id===data.company_id)){toast("Entreprise inconnue.");return;}
    if(db.products.some(product=>product.id!==existing?.id&&product.company_id===data.company_id&&String(product.code||"").trim().toLocaleLowerCase("fr")===data.code.toLocaleLowerCase("fr"))){toast("Ce code produit existe déjà dans cette entreprise.");return;}
    const now=new Date().toISOString(),record={...existing,...data,id:existing?.id||localId(),created_at:existing?.created_at||now,updated_at:now,active:true};
    if(existing){const before={...existing};Object.assign(existing,record);audit("UPDATE","products",record.id,"Modification du produit "+record.code,before,record);}
    else{db.products.push(record);audit("CREATE","products",record.id,"Identification du produit "+record.code,null,record);}
    saveDB();$("productDialog").close();form.reset();refreshAll();if(!existing)completeQuickAdd("product",record);toast(existing?"Produit mis à jour.":"Produit enregistré.");
  }
  // Ouvre le formulaire équipement existant sans modifier son fonctionnement.
  function openEquipmentDialog(id=null,quickName=""){
    const existing=id?db.equipment.find(x=>x.id===id):null;
    if(id&&!existing){toast("Équipement introuvable. Actualise la liste puis réessaie.");return;}
    if(existing&&!canManageEquipment(existing)){toast("Modification réservée au vérificateur de la structure ou à l’administrateur.");return;}
    if(!existing&&!(isAdmin()||isModerator())){toast("Ajout réservé au modérateur entreprise ou à l’administrateur.");return;}
    const form=$("equipmentForm");
    form.querySelector('input[type="hidden"][name="id"]')?.remove();
    form.querySelector('input[type="hidden"][name="company_id"]')?.remove();
    form.reset();
    fillOptions();
    $("equipmentDialogTitle").textContent=existing?"Modifier un équipement":"Nouvel équipement";

    // Ciblage explicite des champs pour garantir le préremplissage du formulaire.
    const field=name=>form.querySelector('[name="'+name+'"]');
    const companySelect=$("equipmentCompanySelect");
    if(existing){
      const hiddenId=document.createElement("input");
      hiddenId.type="hidden";hiddenId.name="id";hiddenId.value=existing.id;
      form.appendChild(hiddenId);
      if(companySelect)companySelect.value=existing.company_id||"";
      populateEquipmentStructureOptions(existing.company_id,existing.department);
      for(const name of ["code","name","department","equipment_type","location","manufacturer","serial","status"]){
        const control=field(name);
        if(control)control.value=existing[name]??"";
      }
      const trackingField=field("cleaning_tracking_started_at");
      if(trackingField)trackingField.value=toLocalInputValue(new Date(existing.cleaning_tracking_started_at||existing.created_at||Date.now()));
    }else{
      const companyId=isAdmin()?(companySelect?.value||db.companies[0]?.id):currentUser.company_id;
      if(companySelect)companySelect.value=companyId||"";
      populateEquipmentStructureOptions(companyId,currentUser?.department||"");
      const department=field("department");
      if(department)department.value=currentUser?.department||department.value;
      if(quickName&&field("name"))field("name").value=quickName;
      const trackingField=field("cleaning_tracking_started_at");
      if(trackingField)trackingField.value=toLocalInputValue(new Date());
    }
    if(isAdmin()){
      $("equipmentCompanyField").classList.remove("hidden");
      if(companySelect)companySelect.disabled=false;
    }else{
      $("equipmentCompanyField").classList.add("hidden");
      if(companySelect)companySelect.disabled=true;
      const hiddenCompany=document.createElement("input");
      hiddenCompany.type="hidden";hiddenCompany.name="company_id";
      hiddenCompany.value=existing?.company_id||currentUser.company_id;
      form.appendChild(hiddenCompany);
    }
    $("equipmentDialog").showModal();
  }
  async function saveEquipment(e){
    e.preventDefault();
    const form=e.target,d=Object.fromEntries(new FormData(form).entries()),id=d.id||null,existing=id?db.equipment.find(x=>x.id===id):null;
    d.code=String(d.code||"").trim();d.name=String(d.name||"").trim();d.department=String(d.department||"").trim();
    d.company_id=existing?.company_id||(isAdmin()?d.company_id:(currentUser?.company_id||d.company_id));
    if(existing&&!canManageEquipment(existing)){toast("Droit de modification insuffisant.");return;}
    if(!existing&&!(isAdmin()||isModerator())){toast("Droit d’ajout insuffisant : modérateur entreprise ou administrateur requis.");return;}
    if(existing&&String(existing.code||"").trim()!==d.code){toast("Le code de référence d’un équipement est immuable et ne peut pas être réutilisé.");return;}
    const now=new Date().toISOString();
    const trackingRaw=String(d.cleaning_tracking_started_at||"").trim();
    const trackingDate=trackingRaw?new Date(trackingRaw):new Date(now);
    if(Number.isNaN(+trackingDate)||trackingDate>new Date()){toast("La date de début du suivi nettoyage doit être valide et ne peut pas être dans le futur.");return;}
    d.cleaning_tracking_started_at=trackingDate.toISOString();

    const domain=window.QUALEXA_EQUIPMENT_DOMAIN;
    let payload,structure;
    if(typeof domain?.validateEquipmentInput==="function"&&typeof domain?.buildEquipmentRecord==="function"){
      const validation=domain.validateEquipmentInput(d,{
        existing,user:currentUser,companies:db.companies,structures:db.structures,
        equipment:db.equipment,mode:currentMode
      });
      if(!validation.valid){
        const messages={
          REQUIRED_FIELDS:"Renseigne le code, la désignation, l’entreprise et la structure.",
          EDIT_FORBIDDEN:"Droit de modification insuffisant.",
          CREATE_FORBIDDEN:"Droit d’ajout insuffisant.",
          UNKNOWN_COMPANY:"Entreprise inconnue. Actualise le formulaire puis réessaie.",
          INVALID_EQUIPMENT_TYPE:"Type d’équipement invalide.",
          UNKNOWN_OR_INACTIVE_STRUCTURE:"Aucune structure active ne correspond à cette entreprise. Vérifie le référentiel des structures.",
          OUT_OF_SCOPE:isModerator()?"Le modérateur est limité à son entreprise.":"Tu ne peux gérer que les équipements de ta propre structure.",
          INVALID_STATUS:"Statut d’équipement invalide.",
          DUPLICATE_CODE:"Ce code équipement existe déjà dans cette entreprise."
        };
        toast(messages[validation.errors[0]]||"Données d’équipement invalides.");return;
      }
      structure=validation.structure;
      payload=domain.buildEquipmentRecord(validation.normalized,{
        existing,structure,id:existing?.id||localId(),
        reference:existing?.equipment_ref||nextReadableReference("EQ"),now
      });
    }else{
      if(!d.code||!d.name||!d.company_id||!d.department){toast("Renseigne le code, la désignation, l’entreprise et la structure.");return;}
      if(!db.companies.some(c=>c.id===d.company_id)){toast("Entreprise inconnue. Actualise le formulaire puis réessaie.");return;}
      if(!["process","measurement"].includes(d.equipment_type)){toast("Type d’équipement invalide.");return;}
      structure=db.structures.find(x=>x.company_id===d.company_id&&x.name===d.department&&x.active!==false);
      if(!structure){toast("Aucune structure active ne correspond à cette entreprise. Vérifie le référentiel des structures.");return;}
      if(!isAdmin()&&!isModerator()&&(structure.id!==currentUser?.structure_id||d.company_id!==currentUser?.company_id)){toast("Tu ne peux gérer que les équipements de ta propre structure.");return;}
      if(isModerator()&&d.company_id!==currentUser.company_id){toast("Le modérateur est limité à son entreprise.");return;}
      const validStatuses=["Disponible","Propre","Sale","En maintenance","Hors service","En attente de qualification"];
      if(d.status&&!validStatuses.includes(d.status)){toast("Statut d’équipement invalide.");return;}
      if(db.equipment.some(x=>x.id!==id&&x.company_id===d.company_id&&String(x.code||"").trim().toLocaleLowerCase("fr")===d.code.toLocaleLowerCase("fr"))){toast("Ce code équipement existe déjà dans cette entreprise.");return;}
      payload={...d,id:existing?.id||localId(),equipment_ref:existing?.equipment_ref||nextReadableReference("EQ"),structure_id:structure.id,company_id:d.company_id,created_at:existing?.created_at||now,updated_at:now};
    }
    if(existing){const old={...existing};Object.assign(existing,payload);audit("UPDATE","equipment",id,`Modification équipement ${payload.code}.`,old,payload);}
    else{db.equipment.push(payload);audit("CREATE","equipment",payload.id,`Création équipement ${payload.code}.`,null,payload);}
    saveDB();$("equipmentDialog").close();form.reset();refreshAll();if(!existing)completeQuickAdd("equipment",payload);toast(existing?"Équipement modifié localement.":"Équipement enregistré localement.");
  }
  function toggleLateEntryFields(){const form=$("entryForm"),field=$("lateJustificationField"),reason=form?.elements.late_justification;if(!form||!field)return;const start=new Date(form.elements.performed_at.value),completed=$("entryOperationCompleted")?.checked!==false,end=completed&&form.elements.operation_end_at.value?new Date(form.elements.operation_end_at.value):null,eq=db.equipment.find(item=>item.id===form.elements.equipment_id.value),cfg=eq?(db.settings.company_structure?.[eq.company_id+"::"+eq.department]||{}):{},threshold=Math.max(0,Number(cfg.late_entry_threshold_minutes??60)),reference=completed&&end&&!Number.isNaN(+end)?end:start,late=!Number.isNaN(+reference)&&Date.now()-reference.getTime()>threshold*60000;field.classList.toggle("hidden",!late);reason.required=late;}
  // Affiche les champs propres au type de nettoyage sélectionné et conserve le sous-type uniquement pour le nettoyage d’équipement.
  // Synchronise les champs conditionnels des nettoyages en utilisant le sélecteur multiple pour les boutons radio.
  function syncCleaningType(){const type=$("entryType")?.value,show=type==="Nettoyage équipement",isLocal=type==="Nettoyage local",field=$("cleaningSubtypeField"),localField=$("localConcernedField");field?.classList.toggle("hidden",!show);localField?.classList.toggle("hidden",!isLocal);const radios=$all("#entryForm input[name=cleaning_subtype]");radios.forEach((r,i)=>{r.required=show&&i===0;if(!show)r.checked=false;});if(!isLocal&&$("entryLocalConcerned"))$("entryLocalConcerned").value="";}
  function toLocalInputValue(date){return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16);}
  function updateOperationEndFromDuration(){const startValue=$("entryPerformedAt").value,raw=$("entryDurationValue")?.value??"",n=raw===""?null:Number(raw),unit=$("entryDurationUnit")?.value||"minutes",duration=n===null?null:n*(unit==="hours"?60:1),endInput=$("entryOperationEndAt");$("entryDuration").value=duration===null?"":String(duration);if(!endInput)return;if(duration!==null&&Number.isFinite(duration)&&duration>=0&&startValue){const start=new Date(startValue);if(!Number.isNaN(+start)){start.setMinutes(start.getMinutes()+duration);endInput.value=toLocalInputValue(start);endInput.readOnly=true;return;}}if(endInput.readOnly)endInput.value="";endInput.readOnly=false;}
  function effectiveOperationDate(e){const actual=e.operation_start_at||e.performed_at;const value=e.late_entry?(e.operation_end_at||actual||e.declaration_at||e.system_entered_at):(e.operation_end_at||e.declaration_at||actual||e.system_entered_at);return new Date(value);}
  function previousProductFor(equipmentId,referenceDate,excludeId=null){const ref=new Date(referenceDate),equipment=db.equipment.find(item=>item.id===equipmentId);return db.entries.filter(x=>!x.deleted&&equipment&&equipmentEntryMatches(x,equipment)&&x.id!==excludeId&&x.type!=="Nettoyage équipement"&&x.status!=="Annulé"&&(x.product||x.batch)&&effectiveOperationDate(x)<ref).sort((a,b)=>effectiveOperationDate(b)-effectiveOperationDate(a))[0]||null;}
  function refreshPreviousProductPreview(){const eqId=$("entryEquipment")?.value,when=$("entryPerformedAt")?.value,prev=eqId&&when?previousProductFor(eqId,new Date(when)):null;const field=$("previousProductField");if(!field)return;field.classList.toggle("hidden",$("entryType").value!=="Nettoyage équipement");$("previousProductPreview").textContent=prev?`${prev.product||"Produit non renseigné"} – Lot : ${prev.batch||"Non renseigné"}`:"Aucune opération précédente avec produit/lot identifié.";field.dataset.previousId=prev?.id||"";}
  function togglePreviousProductOverride(){const on=$("changePreviousProduct").checked;$("previousProductOverrideFields").classList.toggle("hidden",!on);$("previousProductOverrideReason").required=on;$("previousProductOverrideName").required=on;}
  function toggleOperationCompletionFields(){const done=$("entryOperationCompleted")?.checked!==false;$("entryDurationField")?.classList.toggle("hidden",!done);$("entryEndAtField")?.classList.toggle("hidden",!done);$("entryDurationValue").required=false;$("entryOperationEndAt").required=done;if(!done){$("entryDurationValue").value="";$("entryDuration").value="";$("entryOperationEndAt").value="";$("entryOperationEndAt").readOnly=false;}else{updateOperationEndFromDuration();}}
  function openEntryDialog(){if(!isCollaborator()&&!isQA()){toast("Seuls les collaborateurs et les utilisateurs AQ habilités peuvent déclarer une opération.");return;}$("entryForm").reset();$("entryEquipmentNotRequired").checked=false;$("entryProductNotRequired").checked=false;$("entryEquipment").disabled=false;$("entryProduct").disabled=false;$("entryEquipmentSearch").required=true;$("entryEquipmentSearch").disabled=false;$("entryProductSearch").required=true;$("entryProductSearch").disabled=false;$("entryBatch").disabled=false;const nowLocal=toLocalInputValue(new Date());$("entryForm").elements.performed_at.value=nowLocal;$("entryForm").elements.operation_end_at.value="";$("entryOperationEndAt").readOnly=false;$("entryDurationValue").value="";$("entryDurationUnit").value="minutes";$("entryDuration").value="";$("entryOperationCompleted").checked=true;toggleOperationCompletionFields();$("changePreviousProduct").checked=false;$("previousProductOverrideFields").classList.add("hidden");togglePreviousProductOverride();fillOptions();$("entryEquipment").value="";$("entryProduct").value="";$("entryEquipmentSearch").value="";$("entryProductSearch").value="";$("addEquipmentFromEntry").classList.add("hidden");$("addProductFromEntry").classList.add("hidden");syncEntryDepartment();syncMeasuredValueField();syncCleaningType();toggleLateEntryFields();refreshPreviousProductPreview();$("entryDialog").showModal();}
  function syncEntryDepartment(){const id=$("entryEquipment").value,eq=db.equipment.find(x=>x.id===id);if($("entryDepartment"))$("entryDepartment").value=eq?.department||currentUser?.department||"";renderEntryOperationTypes(eq?.department||currentUser?.department,$("entryType")?.value||"");syncMeasuredValueField();}
  function syncMeasuredValueField(){const eq=db.equipment.find(x=>x.id===$("entryEquipment").value);const field=$("measuredValueField");if(field)field.classList.toggle("hidden",eq?.equipment_type!=="measurement");}
  function validateEntryInput(input,equipment,options={}){
    if(!equipment)return "Équipement introuvable.";
    const allowedTypes=operationDomainsForStructure(equipment.department||"").flatMap(domain=>domain.types.map(type=>type.name));
    if(!allowedTypes.includes(input.type))return "Type d’opération non autorisé pour la structure de l’équipement.";
    const start=options.start||new Date(input.performed_at);
    const completed=options.completed??(input.operation_completed===true||["true","yes","oui","1"].includes(String(input.operation_completed||"").toLowerCase()));
    const end=options.end||(input.operation_end_at?new Date(input.operation_end_at):null);
    if(Number.isNaN(+start)||start>new Date())return "Date de début invalide ou future.";
    if(completed&&(!end||Number.isNaN(+end)||end<start||end>new Date()))return "Une opération terminée exige une fin valide comprise entre le début et maintenant.";
    if(input.type==="Nettoyage équipement"&&!["major","minor"].includes(input.cleaning_subtype))return "La nature du nettoyage doit être sélectionnée : majeur ou mineur.";
    const blockedTypes=["Pesée","Fabrication","Conditionnement","Utilisation équipement","Utilisation instrument CQ"];
    if(["Hors service","En maintenance","En attente de qualification"].includes(equipment.status)&&blockedTypes.includes(input.type))return "Opération bloquée : équipement "+equipment.status.toLowerCase()+".";
    if(equipment.equipment_type==="process"&&blockedTypes.includes(input.type)){const cfg=db.settings.company_structure?.[equipment.company_id+"::"+equipment.department]||{};if(getCleaningState(equipment).expired&&(cfg.cleaning_limit_action||"alert")==="block")return "Nettoyage majeur requis pour "+equipment.code+" : opération bloquée selon la règle de la structure.";}
    return "";
  }
  async function saveEntry(e){e.preventDefault();if(!isCollaborator()&&!isQA()){toast("Déclaration réservée aux collaborateurs et à l’Assurance qualité.");return;}const form=e.target,d=Object.fromEntries(new FormData(form).entries()),equipmentNotRequired=$("entryEquipmentNotRequired").checked,productNotRequired=$("entryProductNotRequired").checked,selectedEquipment=db.equipment.find(x=>x.id===d.equipment_id),selectedProduct=db.products.find(x=>x.id===d.product_id);if(!equipmentNotRequired&&(!selectedEquipment||!canSeeEquipment(selectedEquipment))){toast("Sélectionne un équipement valide ou coche « Équipement non nécessaire ».");return;}if(!productNotRequired&&(!selectedProduct||selectedProduct.active===false)){toast("Sélectionne un produit identifié ou coche « Produit non nécessaire ».");return;}if(d.type==="Nettoyage équipement"&&equipmentNotRequired){toast("Une opération de nettoyage exige la sélection de l’équipement concerné.");return;}const eq=equipmentNotRequired?{id:null,code:"NA",name:"NA",department:currentUser?.department||"",company_id:currentUser?.company_id||db.companies[0]?.id,structure_id:currentUser?.structure_id||null,equipment_type:"none",status:"NA"}:selectedEquipment;if(!productNotRequired&&selectedProduct.company_id!==eq.company_id){toast("Le produit et le périmètre entreprise de la déclaration doivent correspondre.");return;}const product=productNotRequired?null:selectedProduct;if(productNotRequired){d.product="NA";d.product_code="NA";d.product_dci="NA";d.product_pharmaceutical_form="NA";d.batch="NA";d.product_id="NA";}else{d.product=product.commercial_name;d.product_code=product.code;d.product_dci=product.dci;d.product_pharmaceutical_form=product.pharmaceutical_form;}if(d.type==="Nettoyage local"){d.local_concerned=String(d.local_concerned||"").trim();d.designation=d.local_concerned||d.product||"NA";d.product=d.designation;}else{d.designation=d.product||"NA";d.local_concerned="";}if(equipmentNotRequired){d.equipment_id="NA";d.equipment_code="NA";d.equipment_name="NA";}if(isQA()){const activeQAs=db.users.filter(user=>user.role==="quality_assurance"&&user.active!==false&&user.company_id===eq.company_id&&(!Array.isArray(user.authorized_structure_ids)||user.authorized_structure_ids.includes(eq.structure_id)));if(activeQAs.length<2){toast("Déclaration AQ impossible : deux comptes AQ actifs et habilités sur cette structure sont nécessaires pour garantir une vérification indépendante.");return;}}
    const isCleaningControlledOperation=["Pesée","Fabrication","Conditionnement","Utilisation équipement","Utilisation instrument CQ"].includes(d.type);
    if(isCleaningControlledOperation&&eq.equipment_type==="process"){
      const cfg=db.settings.company_structure?.[eq.company_id+"::"+eq.department]||{};
      const rule=cfg.cleaning_limit_action||"alert";
      const cleaning=getCleaningState(eq);
      if(cleaning.expired){
        const reason=[cleaning.maxDays>0&&cleaning.daysRemaining<=0?"limite de "+cleaning.maxDays+" jour(s) atteinte":"",cleaning.maxLots>0&&cleaning.lotsRemaining<=0?"limite de "+cleaning.maxLots+" lots atteinte":""].filter(Boolean).join(" et ");
        const message="Nettoyage majeur requis pour "+eq.code+" : "+reason+". ";
        if(rule==="block"){toast(message+"Nouvelle opération de production bloquée jusqu’à la vérification AQ du nettoyage.");return;}
        toast(message+"Alerte : la déclaration reste autorisée.");
      }
    }
    const start=new Date(d.performed_at),completed=$("entryOperationCompleted")?.checked!==false;let end=completed&&d.operation_end_at?new Date(d.operation_end_at):null;const durationRaw=String($("entryDurationValue")?.value??"");let durationMinutes=!completed||durationRaw===""?null:Number(d.operation_duration_minutes);if(durationMinutes!==null&&(!Number.isFinite(durationMinutes)||durationMinutes<0)){toast("La durée de l’opération doit être un nombre positif ou égal à zéro.");return;}if(durationMinutes!==null){end=new Date(start.getTime()+durationMinutes*60000);d.operation_end_at=toLocalInputValue(end);}else if(completed&&end&&!Number.isNaN(+end)){durationMinutes=Math.round((end.getTime()-start.getTime())/60000);d.operation_duration_minutes=String(durationMinutes);}else if(!completed){end=null;d.operation_end_at="";}
    const validationMessage=validateEntryInput({...d,designation:d.designation||d.product||"NA",operation_completed:completed},eq,{start,end,completed});if(validationMessage){toast(validationMessage);return;}
    if(!d.performed_at||Number.isNaN(+start)||start>new Date()){toast("La date et l’heure de début doivent être renseignées et ne peuvent pas être dans le futur.");return;}if(completed&&(!d.operation_end_at||!end||Number.isNaN(+end))){toast("Renseigne la date et l’heure de fin ou une durée pour la calculer automatiquement.");return;}if(completed&&end&& (Number.isNaN(+end)||end<start||end>new Date())){toast("La date/heure de fin doit être postérieure ou égale au début et ne peut pas être dans le futur. Vérifiez la durée sélectionnée.");return;}
    if(d.type==="Nettoyage équipement"&&!d.cleaning_subtype){toast("La nature du nettoyage doit être sélectionnée : mineur (partiel) ou majeur (complet).");return;}
    const enteredAt=new Date(),lateCfg=db.settings.company_structure?.[eq.company_id+"::"+eq.department]||{},lateThreshold=Math.max(0,Number(lateCfg.late_entry_threshold_minutes??60)),lateReference=completed?end:start,late=enteredAt.getTime()-lateReference.getTime()>lateThreshold*60000;const lateJustification=String(d.late_justification||"").trim();if(late&&!lateJustification){$("lateJustificationField").classList.remove("hidden");$("entryForm").elements.late_justification.required=true;toast("Cette opération dépasse le seuil de saisie tardive de "+lateThreshold+" minute(s). Une justification est obligatoire.");return;}d.late_justification=late?lateJustification:"";

    if(eq.equipment_type!=="measurement")delete d.measured_value;
    if(["Hors service","En maintenance","En attente de qualification"].includes(eq.status)&&["Pesée","Fabrication","Conditionnement","Utilisation équipement","Utilisation instrument CQ"].includes(d.type)){toast("Opération bloquée : équipement "+eq.status.toLowerCase()+".");return;}
    delete d.attachment_file;delete d.actual_performed_at;const file=$("attachmentFile").files[0];let attachment=activeEntry?.attachment||null;if(file){if(file.size>MAX_FILE){toast("Fichier trop volumineux : taille maximale 1 Mo.");return;}try{attachment=await storeAttachmentFile(file);}catch(error){toast("Pièce jointe non enregistrée : "+error.message);return;}}
    const startISO=start.toISOString(),endISO=end?end.toISOString():null,qaDeclaration=isQA();const item={id:localId(),operation_code:nextOperationCode(enteredAt,eq.company_id||currentUser.company_id||db.companies[0].id),declaration_kind:completed?"operation_complete":"operation_in_progress",...d,operation_completed:completed,operation_duration_minutes:completed?durationMinutes:null,realizer_name:currentUser.full_name,department:eq.department,equipment_code:eq.code,equipment_name:eq.name,equipment_type:eq.equipment_type||"process",performed_at:startISO,operation_start_at:startISO,operation_end_at:endISO,declaration_at:new Date(d.declaration_at||enteredAt).toISOString(),actual_performed_at:startISO,late_entry:late,late_justification:d.late_justification||"",system_entered_at:enteredAt.toISOString(),declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,created_by_id:currentUser.id,created_by_name:currentUser.full_name,created_at:enteredAt.toISOString(),cleaning_subtype:d.cleaning_subtype||"",company_id:eq.company_id||currentUser.company_id||db.companies[0].id,structure_id:eq.structure_id,status:"Brouillon",workflow_stage:"realization",verification_exempt:false,equipment_status_before:equipmentNotRequired?"NA":eq.status,attachment};
    if(d.type==="Nettoyage équipement") {const previous=previousProductFor(eq.id,startISO);item.previous_product=previous?.product||"";item.previous_batch=previous?.batch||"";item.previous_operation_id=previous?.id||null;if($("changePreviousProduct").checked){const reason=$("previousProductOverrideReason").value.trim();if(!reason||!$("previousProductOverrideName").value.trim()){toast("Le nom du produit précédent et la justification du changement sont obligatoires.");return;}item.previous_product=$("previousProductOverrideName").value.trim();item.previous_batch=$("previousProductOverrideBatch").value.trim();item.previous_product_override=true;item.previous_product_override_reason=reason;item.previous_product_override_by=currentUser.full_name;item.previous_product_override_at=enteredAt.toISOString();}}
    item.equipment_status_to_apply=d.final_status&&d.final_status!=="Sans objet"?d.final_status:null;
    item.cleaning_status="En attente de vérification AQ";
    
    db.entries.unshift(item);
    audit("INSERT","entries",item.id,`Déclaration ${item.type} – ${item.department} – ${item.batch||"sans lot"}${item.measured_value?" – valeur mesurée : "+item.measured_value:""}`,null,{...item,attachment:item.attachment?{name:item.attachment.name,size:item.attachment.size}:null});$("entryDialog").close();form.reset();refreshAll();if(qaDeclaration){toast("Déclaration AQ enregistrée. Confirme la signature de réalisation.");openSignature(item.id,"realize");}else toast("Opération déclarée. Signature du réalisateur requise.");}
  // =====================================================================
  // CYCLE DE VIE D'UNE OPÉRATION NON TERMINÉE / DÉCLARATION DE FIN
  // Codifications : operation_in_progress = déclaration initiale ; operation_end = déclaration de fin distincte.
  // Règle ALCOA : la déclaration initiale n'est jamais mise à jour par la déclaration de fin.
  // =====================================================================
  const OPERATION_DECLARATION_KIND=Object.freeze({IN_PROGRESS:"operation_in_progress",END:"operation_end"});
  let finishingEntryId=null;

  // OP-... : déclaration initiale. Les champs de fin restent non renseignés ; "En cours" est une valeur d'affichage.
  function isInitialOperationInProgress(entry){
    return !!entry&&(entry.declaration_kind===OPERATION_DECLARATION_KIND.IN_PROGRESS||entry.operation_completed===false)&&!entry.parent_entry_id;
  }

  // Même codification séquentielle que toute nouvelle opération du registre ; parent_entry_id conserve le lien avec la déclaration initiale.
  function openFinishOperationDialog(id){
    const entry=db.entries.find(x=>x.id===id);
    if(!entry||!canSeeEntry(entry)||!isInitialOperationInProgress(entry)||entry.status==="Annulé"||
      db.entries.some(x=>x.parent_entry_id===entry.id&&x.declaration_kind===OPERATION_DECLARATION_KIND.END&&!x.deleted)){
      toast("La déclaration de fin n’est pas disponible pour cette opération.");return;
    }
    if(currentUser.role!=="collaborator"){toast("La déclaration de fin est réservée à un collaborateur habilité.");return;}
    finishingEntryId=id;
    $("finishOperationInfo").textContent=entry.operation_code+" · "+entry.equipment_code+" · "+entry.type+" · Début : "+fmt(entry.operation_start_at||entry.performed_at);
    $("finishOperationForm").reset();
    $("finishOperationAt").value=toLocalInputValue(new Date());
    $("finishOperationDialog").showModal();
  }

  // Création d’une nouvelle déclaration avec le prochain numéro séquentiel du registre ; l’initiale reste inchangée.
  function submitFinishOperation(ev){
    ev.preventDefault();
    const parent=db.entries.find(x=>x.id===finishingEntryId),raw=$("finishOperationAt").value;
    if(!parent||!canSeeEntry(parent)||!isInitialOperationInProgress(parent)||!raw)return;
    const end=new Date(raw),start=new Date(parent.operation_start_at||parent.performed_at);
    if(Number.isNaN(+end)||end<start||end>new Date()){
      toast("La date et l’heure de fin doivent être comprises entre le début et maintenant.");return;
    }
    if(db.entries.some(x=>x.parent_entry_id===parent.id&&x.declaration_kind===OPERATION_DECLARATION_KIND.END&&!x.deleted)){
      toast("Une déclaration de fin existe déjà pour cette opération.");return;
    }
    const now=new Date();
    const child={
      ...parent,id:localId(),operation_code:nextOperationCode(now,parent.company_id||currentUser.company_id||db.companies[0].id),
      parent_entry_id:parent.id,declaration_kind:OPERATION_DECLARATION_KIND.END,
      operation_completed:true,operation_end_at:end.toISOString(),
      operation_duration_minutes:Math.round((end-start)/60000),
      observation:[String(parent.observation||"").trim(),"Fin de l'opération"].filter(Boolean).join("\n"),
      performed_at:parent.performed_at,realizer_name:currentUser.full_name,
      created_by_id:currentUser.id,created_by_name:currentUser.full_name,
      declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,
      created_at:now.toISOString(),system_entered_at:now.toISOString(),declaration_at:now.toISOString(),
      realization_signed_at:null,realization_signed_by:null,realization_signed_by_id:null,realization_comment:"",
      verified_at:null,verified_by:null,verified_by_id:null,verification_comment:"",
      verified_by_qa_at:null,verified_by_qa:null,verified_by_qa_id:null,qa_comment:"",
      status:"Brouillon",workflow_stage:"realization",verification_exempt:false,
      attachment:null,attachment_ref:"",late_entry:false,late_justification:""
    };
    db.entries.unshift(child);
    audit("DECLARE_OPERATION_END","entries",child.id,"Déclaration de fin "+child.operation_code+" liée à "+parent.operation_code,
      {parent_entry_id:parent.id},{...child},"Déclaration distincte ; déclaration initiale conservée sans modification.");
    saveDB();$("finishOperationDialog").close();refreshAll();
    toast("Déclaration de fin créée. Confirme maintenant ta signature.");
    openSignature(child.id,"realize");finishingEntryId=null;
  }
  function readFile(file){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=reject;r.readAsDataURL(file);});}
  function canSignRealization(entry){
    const policy=window.QUALEXA_OPERATION_WORKFLOW_POLICY?.canSignRealization;
    if(typeof policy==="function")return policy(entry,currentUser,{canSeeEntry});
    return !!entry&&!entry.deleted&&canSeeEntry(entry)&&!entry.realization_signed_at&&["Brouillon","Retourné pour correction"].includes(entry.status)&&entry.workflow_stage==="realization"&&entry.declared_by_id===currentUser?.id&&(isCollaborator()||isQA());
  }
  function openSignature(id,action){
    activeEntry=db.entries.find(e=>e.id===id);if(!activeEntry||!canSeeEntry(activeEntry)||activeEntry.status==="Annulé")return;if(action==="realize"&&!canSignRealization(activeEntry)){toast("Seul le déclarant initial, collaborateur ou AQ habilité, peut signer la réalisation.");return;}
    if(action==="verify"&&!canVerifyStructure(activeEntry)){toast("Seuls les vérificateurs habilités de cette entreprise et de cette structure peuvent vérifier l’opération.");return;}
    if(action==="verifyqa"&&!(typeof window.QUALEXA_OPERATION_WORKFLOW_POLICY?.canVerifyQA==="function"?window.QUALEXA_OPERATION_WORKFLOW_POLICY.canVerifyQA(activeEntry,currentUser,{canSeeEntry}):isQA()&&activeEntry.status==="En attente de vérification AQ"&&!!activeEntry.verified_at&&activeEntry.verified_by_id!==currentUser.id&&activeEntry.realization_signed_by_id!==currentUser.id)){toast("La vérification finale AQ doit être effectuée par un utilisateur distinct du réalisateur et du vérificateur de structure.");return;}
    signatureAction=action;
    const titles={realize:"Signer la réalisation",verify:"Vérification du superviseur de structure",verifyqa:"Vérification Assurance qualité"};
    $("signatureTitle").textContent=titles[action]||titles.realize;
    $("signatureEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department} · ${activeEntry.realizer_name}`;
    $("signatureForm").reset();$("signatureDialog").showModal();
  }
  async function submitSignature(e){
 e.preventDefault();if(typeof activeBusinessEventId!=="undefined"&&activeBusinessEventId)return submitBusinessEventSignature(e);if(!activeEntry)return;const password=String(e.target.elements.password.value||""),comment=String(e.target.elements.comment.value||"").trim();if(!password){toast("Le mot de passe est obligatoire pour confirmer la signature.");return;}if(String(currentUser.password||"")!==password){audit("FAILED_SIGNATURE","entries",activeEntry.id,"Échec de confirmation du mot de passe lors d’une signature.",null,{actor_id:currentUser.id},"Mot de passe absent ou incorrect");toast("Mot de passe incorrect : signature refusée.");return;}
 const now=new Date().toISOString(),stage=signatureAction==="realize"?"realization":signatureAction==="verify"?"structure_verification":"qa_verification",old={...activeEntry};
 if(stage==="realization"){if(!canSignRealization(activeEntry)){toast("Seul le déclarant initial, collaborateur ou AQ habilité, peut signer la réalisation.");return;}activeEntry.realization_signed_at=now;activeEntry.realization_signed_by_id=currentUser.id;activeEntry.realization_signed_by=currentUser.full_name;activeEntry.realization_comment=comment;activeEntry.status="En attente de vérification structure";activeEntry.workflow_stage="structure_verification";if(["En maintenance","Hors service"].includes(activeEntry.equipment_status_to_apply)){const equipment=db.equipment.find(x=>x.id===activeEntry.equipment_id);if(equipment){equipment.operational_status_before=equipment.status;equipment.status=activeEntry.equipment_status_to_apply;activeEntry.equipment_status_applied=true;audit("APPLY_EQUIPMENT_STATUS_AT_REALIZATION","equipment",equipment.id,"Statut maintenance/hors service appliqué dès la signature de réalisation.",{status:equipment.operational_status_before},{status:equipment.status},"Statut déclaré dans l’opération");}}}
 else if(stage==="structure_verification"){if(!canVerifyStructure(activeEntry)){toast("Vérification réservée au superviseur habilité de la structure.");return;}activeEntry.verified_at=now;activeEntry.verified_by=currentUser.full_name;activeEntry.verified_by_id=currentUser.id;activeEntry.verification_comment=comment;activeEntry.status="En attente de vérification AQ";activeEntry.workflow_stage="qa_verification";}
 else {if(!(typeof window.QUALEXA_OPERATION_WORKFLOW_POLICY?.canVerifyQA==="function"?window.QUALEXA_OPERATION_WORKFLOW_POLICY.canVerifyQA(activeEntry,currentUser,{canSeeEntry}):isQA()&&canSeeEntry(activeEntry)&&activeEntry.status==="En attente de vérification AQ"&&!!activeEntry.verified_at&&!!activeEntry.verified_by_id&&activeEntry.verified_by_id!==currentUser.id&&activeEntry.realization_signed_by_id!==currentUser.id)){toast("La vérification finale AQ exige un réalisateur et un vérificateur de structure distincts de l’utilisateur AQ.");return;}activeEntry.verified_by_qa_at=now;activeEntry.verified_by_qa=currentUser.full_name;activeEntry.verified_by_qa_id=currentUser.id;activeEntry.qa_comment=comment;activeEntry.status="Opération vérifiée AQ";activeEntry.workflow_stage="completed";if(activeEntry.equipment_status_to_apply&&!activeEntry.equipment_status_applied){const equipment=db.equipment.find(x=>x.id===activeEntry.equipment_id);if(equipment){equipment.operational_status_before=equipment.status;equipment.status=activeEntry.equipment_status_to_apply;activeEntry.equipment_status_applied=true;}}if(activeEntry.type==="Nettoyage équipement"&&activeEntry.cleaning_subtype==="major"&&activeEntry.operation_completed!==false){const equipment=db.equipment.find(x=>x.id===activeEntry.equipment_id);if(equipment){const cleaningEnd=activeEntry.operation_end_at||activeEntry.performed_at,days=cleaningDays(activeEntry.company_id,activeEntry.department),valid=new Date(cleaningEnd);activeEntry.clean_last_major_at=cleaningEnd;if(days>0){valid.setDate(valid.getDate()+days);valid.setHours(23,59,59,999);equipment.clean_valid_until=valid.toISOString();activeEntry.clean_valid_until=equipment.clean_valid_until;}else{equipment.clean_valid_until=null;activeEntry.clean_valid_until=null;}equipment.cleaning_status="Propre";recomputeEquipmentCleanState(equipment);}}}
 audit("SIGN_OPERATION","entries",activeEntry.id,`Signature ${stage} – ${activeEntry.operation_code}.`,old,{...activeEntry});saveDB();$("signatureDialog").close();refreshAll();toast(stage==="qa_verification"?"Opération vérifiée par l’Assurance qualité.":stage==="structure_verification"?"Vérification de la structure effectuée. En attente de l’AQ.":"Réalisation signée, en attente de vérification.");
}
  function logicallyDeleteEntry(id){
    const entry=db.entries.find(x=>x.id===id);
    if(!entry)return;
    toast("La suppression des opérations est désactivée. Utilise uniquement l’annulation tracée avec motif et signature.");
  }
  // Aligne les actions de retour affichées sur les mêmes règles que le service de transition.
  function canRejectEntry(entry){
    const policy=window.QUALEXA_OPERATION_WORKFLOW_POLICY?.canRejectOperation;
    if(typeof policy==="function")return policy(entry,currentUser,{canSeeEntry,canVerifyStructure});
    if(!entry||entry.deleted||entry.status==="Annulé")return false;
    if(entry.workflow_stage==="realization")return currentUser?.role==="collaborator"&&entry.declared_by_id===currentUser.id&&entry.status==="Brouillon"&&!entry.realization_signed_at&&canSeeEntry(entry);
    if(entry.workflow_stage==="structure_verification")return canVerifyStructure(entry);
    if(entry.workflow_stage==="qa_verification")return currentUser?.role==="quality_assurance"&&entry.status==="En attente de vérification AQ"&&!!entry.realization_signed_at&&!!entry.verified_at&&!!entry.verified_by_id&&entry.realization_signed_by_id!==currentUser.id&&entry.verified_by_id!==currentUser.id&&canSeeEntry(entry);
    return false;
  }
  function canCancelEntry(entry){
    const policy=window.QUALEXA_OPERATION_WORKFLOW_POLICY?.canCancelOperation;
    if(typeof policy==="function")return policy(entry,currentUser,{sameCompany,canSeeEntry,canVerifyStructure});
    if(!entry||entry.deleted||entry.status==="Annulé"||!sameCompany(entry)||!canSeeEntry(entry))return false;
    const realizationStarted=!!entry.realization_signed_at||!!entry.verified_at||!!entry.verified_by_qa_at;
    if(!realizationStarted)return currentUser?.role==="collaborator"&&entry.declared_by_id===currentUser.id;
    return isQA();
  }
  function openCancelDialog(id){
    activeEntry=db.entries.find(e=>e.id===id);
    if(!canCancelEntry(activeEntry)){toast("L’annulation est réservée à l’AQ ou au vérificateur habilité pour cette opération déclarée.");return;}
    $("cancelEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;
    $("cancelForm").reset();$("cancelDialog").showModal();
  }
  function restoreEquipmentStatusFromEntry(entry){
    if(!entry||!entry.equipment_status_applied)return;
    const equipment=db.equipment.find(x=>x.id===entry.equipment_id);
    if(!equipment)return;
    const imposed=entry.equipment_status_to_apply;
    if(imposed&&equipment.status===imposed){const previous=equipment.operational_status_before||entry.equipment_status_before||"Disponible";equipment.status=previous;audit("RESTORE_EQUIPMENT_STATUS","equipment",equipment.id,"Statut restauré après refus ou annulation.",{status:imposed},{status:previous},"Opération "+(entry.operation_code||entry.id)+" refusée ou annulée");}
    entry.equipment_status_applied=false;
  }
  async function submitCancellation(e){
    e.preventDefault();
    if(!canCancelEntry(activeEntry)){toast("Tu n’es pas habilité à annuler cette opération.");return;}
    const reason=String(e.target.elements.reason.value||"").trim(),detail=String(e.target.elements.detail.value||"").trim(),password=String(e.target.elements.password.value||"");
    if(!reason){toast("Sélectionne un motif d’annulation.");return;}
    if(!password||String(currentUser.password||"")!==password){audit("FAILED_CANCELLATION_SIGNATURE","entries",activeEntry.id,"Échec de confirmation du mot de passe lors d’une annulation.",null,{actor_id:currentUser.id},"Mot de passe absent ou incorrect");toast("Mot de passe incorrect. Annulation refusée.");return;}
    const old={...activeEntry},now=new Date().toISOString();
    restoreEquipmentStatusFromEntry(activeEntry);
    activeEntry.status="Annulé";activeEntry.workflow_stage="cancelled";activeEntry.cancelled_at=now;activeEntry.cancelled_by=currentUser.full_name;activeEntry.cancelled_by_id=currentUser.id;activeEntry.cancellation_reason=reason;activeEntry.cancellation_detail=detail;
    audit("CANCEL_OPERATION","entries",activeEntry.id,`Annulation de ${activeEntry.operation_code} : ${reason}.`,old,{...activeEntry},detail);
    saveDB();$("cancelDialog").close();refreshAll();toast("Opération annulée. Elle reste conservée dans le registre et l’audit trail.");
}
  function openReviewDialog(id,action){activeEntry=db.entries.find(x=>x.id===id);if(!activeEntry)return;reviewAction=action;$("reviewDialogTitle").textContent=action==="reject"?"Refus et retour pour correction":"Correction de l’opération";$("reviewReasonLabel").classList.toggle("hidden",action==="correct");$("reviewDescriptionLabel").classList.toggle("hidden",action!=="correct");$("reviewForm").elements.reason.required=action==="reject";$("reviewForm").elements.corrected_description.required=action==="correct";$("reviewForm").elements.corrected_performed_at.required=action==="correct";$("reviewForm").reset();if(action==="correct"){for(const key of ["corrected_description","corrected_product","corrected_batch","corrected_measured_value","corrected_observation","corrected_attachment_ref","corrected_performed_at"]){if($("reviewForm").elements[key])$("reviewForm").elements[key].value=key==="corrected_performed_at"?new Date(activeEntry.performed_at).toISOString().slice(0,16):(activeEntry[key.replace("corrected_","")]||"");}}$("reviewEntryInfo").textContent=`${activeEntry.equipment_code} · ${activeEntry.type} · ${activeEntry.department}`;$("reviewDialog").showModal();}
  async function submitReview(e){
 e.preventDefault();if(!activeEntry)return;const reason=String(e.target.elements.reason.value||"").trim(),old={...activeEntry},now=new Date().toISOString();
 const workflow=window.QUALEXA_OPERATION_TRANSITIONS;
 if(reviewAction==="reject"){
  if(!reason){toast("Le motif du refus est obligatoire.");return;}
  const result=workflow?.prepareOperationRejection?.(activeEntry,currentUser,{canSeeEntry,canVerifyStructure},{reason,now:()=>now});
  if(!result?.ok){toast(result?.code==="NOT_AUTHORIZED"?"Tu n’es pas habilité à retourner cette opération à cette étape.":"Impossible de préparer le retour pour correction.");return;}
  restoreEquipmentStatusFromEntry(activeEntry);Object.assign(activeEntry,result.entry);
  audit("REJECT_OPERATION","entries",activeEntry.id,`Retour pour correction de ${activeEntry.operation_code}.`,old,{...activeEntry},reason);saveDB();$("reviewDialog").close();refreshAll();toast("Opération retournée pour correction.");return;
 }
 const correction={
  description:String(e.target.elements.corrected_description.value||"").trim(),
  product:e.target.elements.corrected_product.value.trim(),
  batch:e.target.elements.corrected_batch.value.trim(),
  measured_value:e.target.elements.corrected_measured_value.value.trim(),
  observation:e.target.elements.corrected_observation.value.trim(),
  attachment_ref:e.target.elements.corrected_attachment_ref.value.trim(),
  performed_at:e.target.elements.corrected_performed_at.value,
  reason
 };
 const result=workflow?.prepareOperationCorrection?.(activeEntry,currentUser,correction,{now:()=>now});
 if(!result?.ok){
  const messages={REQUIRED_FIELDS:"La description et la date/heure corrigées sont obligatoires.",FUTURE_DATE:"La date de réalisation corrigée ne peut pas être dans le futur.",INVALID_INTERVAL:"La correction doit respecter début ≤ fin ≤ maintenant.",NOT_AUTHORIZED:"Seul le déclarant initial peut corriger cette opération."};
  toast(messages[result?.code]||"Correction impossible.");return;
 }
 Object.assign(activeEntry,result.entry);
 audit("CORRECT_OPERATION","entries",activeEntry.id,`Correction de ${activeEntry.operation_code}; circuit de signature réinitialisé.`,old,{...activeEntry});saveDB();$("reviewDialog").close();refreshAll();toast("Correction enregistrée localement avec historique. Le circuit de signature recommence.");
}
  async function downloadAttachment(id){const entry=db.entries.find(x=>x.id===id);if(!entry?.attachment)return;const anchor=document.createElement("a");anchor.download=entry.attachment.name||"piece-jointe";if(entry.attachment.data){anchor.href=entry.attachment.data;anchor.click();return;}try{const blob=await getAttachmentBlob(entry.attachment.id);if(!blob){toast("Fichier introuvable dans IndexedDB sur ce navigateur.");return;}const url=URL.createObjectURL(blob);anchor.href=url;anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1500);}catch(error){toast("Lecture de la pièce jointe impossible : "+error.message);}}
  // Présente les actions de détail uniquement lorsqu'elles sont autorisées par le workflow courant.
  function showDetail(id){
    const e=db.entries.find(x=>x.id===id);if(!e)return;
    const field=(label,value)=>`<div class="detail-item"><span>${label}</span><b>${esc(value||"—")}</b></div>`;
    const section=(title,content)=>`<section class="detail-section"><h4>${title}</h4><div class="detail-grid">${content}</div></section>`;
    let html=section("Identification",field("Identification de l’opération",e.operation_code||"—")+field("Entreprise",companyName(e.company_id))+field("Structure",e.department)+field("Type de registre",e.type)+field("Date et heure de déclaration",fmt(e.declaration_at||e.operation_start_at||e.performed_at))+field("Date et heure de début",fmt(e.operation_start_at||e.performed_at))+field("Déclaration initiale associée",e.parent_entry_id?(db.entries.find(x=>x.id===e.parent_entry_id)?.operation_code||e.parent_entry_id):"—")+field("Date et heure de fin",fmt(e.operation_end_at))+field("Durée de l’opération",e.operation_duration_minutes?`${Math.floor(Number(e.operation_duration_minutes)/60)} h ${Number(e.operation_duration_minutes)%60} min`:"—")+field("Type de nettoyage",e.cleaning_subtype==="major"?"Nettoyage majeur (complet)":e.cleaning_subtype==="minor"?"Nettoyage mineur (partiel)":"—")+field("Fin de validité du nettoyage",fmt(e.clean_valid_until))+field("Nom de l’équipement",e.equipment_name)+field("Codification équipement",e.equipment_code)+field("Catégorie équipement",e.equipment_type==="measurement"?"Équipement de mesure":"Équipement de process")+field("Valeur mesurée",e.measured_value)+field("Produit",e.product)+field("N° de lot",e.batch)+field("Produit précédent",e.previous_product||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.product||"—")+field("N° de lot du produit précédent",e.previous_batch||previousProductFor(e.equipment_id,e.operation_start_at||e.performed_at,e.id)?.batch||"—")+field("Justification changement produit précédent",e.previous_product_override_reason||"—")+field("Nom du réalisateur",e.realizer_name)+field("Vérification requise",e.verification_exempt?"Non – exemption de vérification enregistrée":"Oui")+field("Enregistrement tardif",e.late_entry?"Oui":"Non")+field("Saisie système",fmt(e.system_entered_at))+field("Déclarant",e.declared_by_name||e.created_by_name)+field("Justification saisie tardive",e.late_justification));
    const relatedFinish=db.entries.find(x=>x.parent_entry_id===e.id&&x.declaration_kind==="operation_end"&&!x.deleted);if(relatedFinish)html+=section("Déclaration de fin associée",field("Référence",relatedFinish.operation_code)+field("Date et heure de fin",fmt(relatedFinish.operation_end_at))+field("Durée calculée",`${Math.floor(Number(relatedFinish.operation_duration_minutes||0)/60)} h ${Number(relatedFinish.operation_duration_minutes||0)%60} min`)+field("Réalisateur de la fin",relatedFinish.realizer_name)+field("Statut",relatedFinish.status)+field("Vérificateur structure",relatedFinish.verified_by)+field("Date vérification structure",fmt(relatedFinish.verified_at))+field("Vérificateur AQ",relatedFinish.verified_by_qa)+field("Date vérification AQ",fmt(relatedFinish.verified_by_qa_at)));html+=section("Compte rendu",`<div class="detail-item detail-wide"><span>Description / opération réalisée</span><p>${esc(e.description||"—")}</p></div><div class="detail-item detail-wide"><span>Observation</span><p>${esc(e.observation||"—")}</p></div>`+field("Statut initial",e.initial_status)+field("Statut final",e.final_status)+field("Référence document",e.attachment_ref));
    const signatureLine=(stageName,title,by,at)=>`<div class="signature-line"><div class="signature-level"><span>${stageName}</span><b>${title}</b></div><div class="signature-person"><span>Signataire</span><b>${esc(by||"En attente")}</b></div><div class="signature-date"><span>Date</span><b>${esc(fmt(at))}</b></div></div>`;
    html+=`<section class="detail-section"><h4>Circuit de signature</h4><div class="signature-list">${signatureLine("Niveau 1","Réalisation",e.realization_signed_by,e.realization_signed_at)}${signatureLine("Niveau 2","Vérification de la structure",e.verification_exempt?"Non requise":e.verified_by,e.verified_at)}${signatureLine("Niveau 3","Vérification Assurance qualité",e.verification_exempt?"Non requise":e.verified_by_qa,e.verified_by_qa_at)}</div></section>`;
    html+=section("Statut de l’opération",field("Statut actuel",e.status));
    const rejectionHistory=e.rejection_history?.length?e.rejection_history:[...(e.rejected_at?[{stage:e.rejected_stage,by:e.rejected_by,at:e.rejected_at,reason:e.rejection_reason}]:[])];
    if(rejectionHistory.length)html+=section("Historique des retours pour correction",rejectionHistory.map((item,index)=>field("Retour n°"+(index+1),fmt(item.at)+" – "+(item.by||"—")+" – "+(item.stage||"—"))+`<div class="detail-item detail-wide"><span>Motif du retour n°${index+1}</span><p>${esc(item.reason||"—")}</p></div>`).join(""));
    if(e.correction_history?.length)html+=section("Historique des corrections",e.correction_history.map((c,i)=>field(`Version ${i+1}`,`${fmt(c.at)} – ${c.by} – ${c.reason}`)+field(`Ancienne description V${i+1}`,c.previous?.description||"—")+field(`Ancien signataire réalisation V${i+1}`,c.previous?.signatures?.realization?.person||"—")+field(`Ancien vérificateur structure V${i+1}`,c.previous?.signatures?.structure?.person||"—")+field(`Ancien vérificateur AQ V${i+1}`,c.previous?.signatures?.qa?.person||"—")).join(""));
    if(e.status==="Annulé")html+=section("Annulation",field("Motif",e.cancellation_reason)+field("Annulée par",e.cancelled_by)+field("Date d’annulation",fmt(e.cancelled_at))+`<div class="detail-item detail-wide"><span>Justification</span><p>${esc(e.cancellation_detail||"—")}</p></div>`);
    if(e.attachment)html+=section("Pièce jointe",field("Nom du fichier",e.attachment.name)+field("Taille",`${Math.round(e.attachment.size/1024)} Ko`)+`<div class="detail-item detail-wide"><button class="secondary" id="detailDownloadAttachment">Télécharger la pièce jointe</button></div>`);
    $("detailContent").innerHTML=html;const acts=[];if(e.status!=="Annulé"){if(canSignRealization(e))acts.push(`<button class="primary" id="detailRealize">Signer la réalisation</button>`);if(canVerifyStructure(e))acts.push(`<button class="primary" id="detailVerify">Vérifier</button>`);if(e.status==="En attente de vérification AQ"&&e.workflow_stage==="qa_verification"&&e.verified_at&&!e.verified_by_qa_at&&!e.verification_exempt&&isQA()&&e.realization_signed_by_id!==currentUser.id&&e.verified_by_id!==currentUser.id)acts.push(`<button class="primary" id="detailVerifyQA">Vérifier (AQ)</button>`);if(canRejectEntry(e))acts.push(`<button class="danger-btn" id="detailReject">Refuser / retourner</button>`);}if(isQA()&&e.type==="Nettoyage équipement"&&e.cleaning_subtype==="major"&&(e.status==="Opération vérifiée AQ"||e.status==="Vérifié AQ"))acts.push(`<button class="secondary" id="editCleanValidity">Modifier la date de fin de validité</button>`);acts.unshift(`<button class="secondary" id="detailExportPdf">Exporter les détails en PDF</button>`);$("detailActions").innerHTML=acts.join("");if($("detailExportPdf"))$("detailExportPdf").onclick=()=>exportEntryDetailPdf(id);if($("detailRealize"))$("detailRealize").onclick=()=>{ $("detailDialog").close();openSignature(id,"realize");};if($("detailVerify"))$("detailVerify").onclick=()=>{$("detailDialog").close();openSignature(id,"verify");};if($("detailVerifyQA"))$("detailVerifyQA").onclick=()=>{$("detailDialog").close();openSignature(id,"verifyqa");};if($("detailReject"))$("detailReject").onclick=()=>{$("detailDialog").close();openReviewDialog(id,"reject");};if($("editCleanValidity"))$("editCleanValidity").onclick=()=>editCleanValidity(id);if(e.attachment)$("detailDownloadAttachment").onclick=()=>downloadAttachment(id);const detailDialog=$("detailDialog");try{if(detailDialog&&!detailDialog.open)detailDialog.showModal();}catch(err){console.error("Ouverture du détail impossible",err);if(detailDialog)detailDialog.setAttribute("open","");toast("Impossible d’ouvrir la fenêtre de détail. Recharge la page et réessaie.");}
  }
  function exportEntryDetailPdf(id){
    const e=db.entries.find(x=>x.id===id);if(!e||!canSeeEntry(e))return;
    // Prépare une copie dédiée au PDF : le contenu de la fenêtre de détail reste intact.
    const detailContainer=document.createElement("div");
    detailContainer.innerHTML=$("detailContent")?.innerHTML||"";
    const hiddenPdfFields=new Set(["Entreprise","Structure","Catégorie équipement","Valeur mesurée","Justification changement produit précédent","Vérification requise","Enregistrement tardif","Saisie système","Justification saisie tardive","Référence document","Déclarant","Durée de l’opération","Durée calculée"]);
    detailContainer.querySelectorAll(".detail-item").forEach(item=>{
      const label=item.querySelector("span")?.textContent?.trim()||"";
      if(hiddenPdfFields.has(label))item.remove();
    });
    // Supprime les sections devenues vides et les commandes interactives qui n'ont pas leur place sur papier.
    detailContainer.querySelectorAll(".detail-section").forEach(section=>{
      const grid=section.querySelector(".detail-grid");
      if(grid&&!grid.children.length)section.remove();
    });
    detailContainer.querySelectorAll("button").forEach(button=>button.closest(".detail-item")?.remove());
    const detail=detailContainer.innerHTML,w=window.open("","_blank");
    if(!w){toast("Autorise les fenêtres contextuelles pour imprimer ou enregistrer en PDF.");return;}
    // Présentation volontairement monochrome, sans aplats ni décorations, dans la continuité de l'export du registre.
    w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Déclaration ${esc(e.operation_code||"")}</title><style id="a4PageStyle">
      @page{size:A4 portrait;margin:12mm}
      *{box-sizing:border-box}
      html,body{background:#fff!important;color:#111!important}
      body{font:10pt Arial,Helvetica,sans-serif;margin:0;line-height:1.4}
      .print-options{display:flex;gap:8px;align-items:center;margin:0 0 14px;padding:9px 0;border-bottom:1px solid #888}
      .print-options strong{margin-right:auto;font-size:10pt}
      .print-options button{border:1px solid #555;border-radius:3px;padding:7px 11px;background:#fff;color:#111;font-weight:600;cursor:pointer}
      header{border-bottom:2px solid #222;padding:0 0 9px;margin:0 0 12px}
      header h1{font-size:16pt;letter-spacing:.2px;margin:0 0 4px;color:#111}
      header p{font-size:8.5pt;color:#333;margin:0;line-height:1.5}
      .detail-section{display:block;border:1px solid #aaa;border-radius:0;padding:8px 9px;margin:0 0 9px;break-inside:auto;page-break-inside:auto}
      .detail-section h4{font-size:10pt;color:#111;margin:0 0 7px;padding:0 0 4px;border-bottom:1px solid #bbb;break-after:avoid;page-break-after:avoid}
      .detail-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 10px}
      .detail-item{display:block;background:#fff!important;border:0;border-bottom:1px solid #ddd;border-radius:0;padding:3px 2px 5px;min-width:0;overflow-wrap:anywhere;break-inside:avoid;page-break-inside:avoid}
      .detail-item span,.detail-item b,.detail-item p{visibility:visible!important;display:block!important}
      .detail-item span{font-size:7.5pt;color:#444!important;font-weight:600;margin:0 0 2px}
      .detail-item b,.detail-item p{font-size:9pt;line-height:1.4;color:#111!important;white-space:pre-wrap;margin:0;font-weight:400}
      .detail-wide{grid-column:1/-1}
      .signature-list{display:grid;gap:6px}
      .signature-line{display:grid;grid-template-columns:1fr 1fr 1fr;gap:7px;border:1px solid #bbb;border-radius:0;padding:7px;break-inside:avoid;page-break-inside:avoid}
      .signature-line span{display:block;font-size:7.5pt;color:#444!important}
      .signature-line b{font-size:8.5pt;color:#111!important}
      .footer{margin-top:12px;border-top:1px solid #888;padding-top:6px;font-size:7.5pt;color:#333;line-height:1.4}
      @media print{
        .print-options{display:none!important}
        body{print-color-adjust:economy;-webkit-print-color-adjust:economy}
        .detail-section,.signature-line{break-inside:auto;page-break-inside:auto}
        .detail-item{break-inside:avoid;page-break-inside:avoid}
        a{color:#111;text-decoration:none}
      }
      @media screen{
        body{max-width:210mm;margin:18px auto;padding:12mm;box-shadow:0 1px 8px #bbb}
      }
    </style></head><body><div class="print-options"><strong>Impression A4</strong><button type="button" onclick="printA4('portrait')">Portrait</button><button type="button" onclick="printA4('landscape')">Paysage</button></div><header><h1>QUALEXA · Q-Logbook GMP</h1><p>Fiche détaillée de l’opération · Référence : ${esc(e.operation_code||"—")}<br>Entreprise : ${esc(companyName(e.company_id))} · Structure : ${esc(e.department||"—")}<br>Édité le ${esc(fmt(new Date()))} · Édité par ${esc(currentUser?.full_name||"—")}</p></header><main class="detail-content">${detail}</main><div class="footer">Copie imprimée des informations enregistrées dans QUALEXA Q-LOGBOOK GMP. Cette impression représente les données disponibles à la date d’édition ; elle ne remplace pas l’enregistrement électronique, les signatures ni l’audit trail.</div><script>function printA4(orientation){const pageStyle=document.getElementById("a4PageStyle");if(pageStyle)pageStyle.textContent="@page{size:A4 "+(orientation==="landscape"?"landscape":"portrait")+";margin:12mm}";document.title="Déclaration ${esc(e.operation_code||"")} – A4 "+(orientation==="landscape"?"paysage":"portrait");setTimeout(()=>window.print(),100);}</script></body></html>`);
    w.document.close();audit("EXPORT_PDF_DETAIL","entries",e.id,"Impression / export PDF du détail de "+(e.operation_code||e.id)+".");
  }