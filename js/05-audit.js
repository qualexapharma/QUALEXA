/* ============================================================
 * E-Logbook GMP — Audit trail : libellés, différences et détails de traçabilité.
 * Version 9.4 — organisation du code sans changement fonctionnel.
 * ============================================================ */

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