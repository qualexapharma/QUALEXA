/* Import CSV des équipements et du registre principal. */
let pendingCsvImport=null;
function csvCell(value){return csvEscape(value);}
function downloadCsvTemplate(kind){
 const headers=kind==="equipment"?["code","name","company","department","location","manufacturer","serial","equipment_type","status","cleaning_tracking_started_at"]:["company","equipment_code","type","performed_at","operation_completed","duration_minutes","product","batch","initial_status","final_status","description","observation","attachment_ref","cleaning_subtype"];
 const sample=kind==="equipment"?["EQ-001","Cuve de fabrication","QUALEXA","Production","Salle P-01","","","process","Disponible","2026-12-18T07:00"]:["QUALEXA","EQ-001","Fabrication","2026-12-18T08:00","true","120","Produit X","LOT-001","Disponible","Disponible","Description de l’opération","Observation éventuelle","",""];
 const content="\uFEFF"+headers.join(";")+"\r\n"+sample.map(csvCell).join(";")+"\r\n";
 const blob=new Blob([content],{type:"text/csv;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=kind==="equipment"?"modele_import_equipements.csv":"modele_import_registre_principal.csv";a.click();URL.revokeObjectURL(url);
}
function parseCsvText(textValue){
 const text=String(textValue||"").replace(/^\uFEFF/,"");const first=(text.split(/\r?\n/,1)[0]||"");const delimiter=(first.match(/;/g)||[]).length> (first.match(/,/g)||[]).length?";":",";
 const rows=[];let row=[],field="",quoted=false;
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'&&text[i+1]==='"'){field+='"';i++;}else if(ch==='"')quoted=false;else field+=ch;}else if(ch==='"')quoted=true;else if(ch===delimiter){row.push(field);field="";}else if(ch==="\n"){row.push(field.replace(/\r$/,""));if(row.some(v=>v.trim()))rows.push(row);row=[];field="";}else field+=ch;}
 if(quoted)throw new Error("Le fichier contient un champ entre guillemets non fermé.");if(field.length||row.length){row.push(field.replace(/\r$/,""));if(row.some(v=>v.trim()))rows.push(row);}
 if(rows.length<2)throw new Error("Le CSV doit contenir une ligne d’en-têtes et au moins une ligne de données.");
 const headers=rows.shift().map(h=>h.trim().toLowerCase());if(new Set(headers).size!==headers.length)throw new Error("Le fichier contient des en-têtes en double.");
 return rows.map((values,index)=>({line:index+2,data:Object.fromEntries(headers.map((h,i)=>[h,String(values[i]??"").trim()]))}));
}
function csvCompany(value){return db.companies.find(c=>c.id===value||c.name.toLocaleLowerCase("fr")===String(value).toLocaleLowerCase("fr"));}
function csvDate(value){if(!value)return null;const text=String(value).trim(),match=text.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s+(\d{2}):(\d{2}))?$/);let d;if(match)d=new Date(Number(match[3]),Number(match[2])-1,Number(match[1]),Number(match[4]||0),Number(match[5]||0));else d=new Date(text);if(Number.isNaN(+d))return null;if(match&&(d.getFullYear()!==Number(match[3])||d.getMonth()!==Number(match[2])-1||d.getDate()!==Number(match[1])))return null;return d;}
function csvBoolean(value){return ["true","oui","1","yes"].includes(String(value||"").trim().toLowerCase());}
function handleCsvFile(event,kind){
 const file=event.target.files?.[0];event.target.value="";if(!file)return;
 if(file.size>5*1024*1024){toast("Fichier CSV trop volumineux (maximum 5 Mo).");return;}
 const reader=new FileReader();reader.onload=()=>{try{const rows=parseCsvText(reader.result);pendingCsvImport=buildCsvPreview(kind,rows);renderCsvPreview();$("csvImportDialog").showModal();}catch(error){toast("Import impossible : "+error.message);}};reader.onerror=()=>toast("Lecture du fichier CSV impossible.");reader.readAsText(file,"UTF-8");
}
function buildCsvPreview(kind,rows){
 const seen=new Set(),valid=[],errors=[];
 for(const row of rows){const d=row.data;let reason="";
  if(kind==="equipment"){
   const company=csvCompany(d.company||(!isAdmin()?currentUser.company_id:"")),department=d.department||currentUser.department;
   const structure=db.structures.find(s=>s.company_id===company?.id&&s.name===department&&s.active!==false);
   const code=d.code||"",name=d.name||"";
   if(!(isAdmin()||currentUser.role==="structure_verifier"||isModerator()))reason="Droit insuffisant pour créer un équipement.";
   else if(!code||!name)reason="Code et désignation obligatoires.";
   else if(!company)reason="Entreprise inconnue.";
   else if(!structure)reason="Structure inconnue ou inactive pour cette entreprise.";
   else if(!isAdmin()&&(company.id!==currentUser.company_id||(!isModerator()&&structure.id!==currentUser.structure_id)))reason="Hors du périmètre autorisé.";
   else if(!["process","measurement"].includes(d.equipment_type||"process"))reason="equipment_type doit être process ou measurement.";
   else if(!["Disponible","Propre","Sale","En maintenance","Hors service","En attente de qualification"].includes(d.status||"Disponible"))reason="Statut équipement non reconnu.";
   else if(isAdmin()&&!d.company)reason="La colonne company est obligatoire pour un administrateur.";
   else if(d.cleaning_tracking_started_at&&(!csvDate(d.cleaning_tracking_started_at)||csvDate(d.cleaning_tracking_started_at)>new Date()))reason="cleaning_tracking_started_at doit être une date valide non future.";
   else if(db.equipment.some(e=>e.company_id===company.id&&e.code.toLowerCase()===code.toLowerCase())||seen.has(company.id+"::"+code.toLowerCase()))reason="Code équipement déjà existant ou répété dans le CSV.";
   else {d._company=company;d._structure=structure;seen.add(company.id+"::"+code.toLowerCase());}
  }else{
   const company=csvCompany(d.company||(!isAdmin()?currentUser.company_id:""));
   const eq=db.equipment.find(e=>e.company_id===company?.id&&e.code.toLocaleLowerCase("fr")===String(d.equipment_code||"").toLocaleLowerCase("fr")&&canSeeEquipment(e));
   const start=csvDate(d.performed_at),done=csvBoolean(d.operation_completed),duration=d.duration_minutes===""?null:Number(d.duration_minutes),end=done&&Number.isFinite(duration)&&start?new Date(start.getTime()+duration*60000):null;
   const duplicate=eq&&start&&db.entries.some(e=>!e.deleted&&e.equipment_id===eq.id&&e.type===d.type&&new Date(e.operation_start_at||e.performed_at).getTime()===start.getTime()&&String(e.batch||"").toLowerCase()===String(d.batch||"").toLowerCase());
   if(!isCollaborator()&&!isQA())reason="Seuls les collaborateurs et l’AQ peuvent importer des opérations.";
   else if(isAdmin()&&!d.company)reason="La colonne company est obligatoire pour un administrateur.";
   else if(!company)reason="Entreprise inconnue.";
   else if(!eq)reason="Équipement introuvable dans l’entreprise indiquée ou hors périmètre." ;
   else if(!d.type||!TYPES.includes(d.type))reason="Type d’opération absent ou non reconnu.";
   else if(!start||start>new Date())reason="Date de début invalide ou future.";
   else if(!d.description)reason="Description obligatoire.";
   else if(done&&(!Number.isFinite(duration)||duration<0))reason="Une opération terminée exige une durée positive ou nulle.";
   else if(duration!==null&&(!Number.isFinite(duration)||duration<0))reason="Durée invalide.";
   else if(duplicate)reason="Opération potentiellement déjà présente (équipement, type, date et lot identiques).";
   else if(validateEntryInput({...d,operation_completed:done},eq,{start,end,completed:done,source:"csv_import"}))reason=validateEntryInput({...d,operation_completed:done},eq,{start,end,completed:done,source:"csv_import"});
   else if(done&&(!Number.isFinite(duration)||duration<0))reason="Une opération terminée exige une durée positive ou nulle.";
   else if(duration!==null&&(!Number.isFinite(duration)||duration<0))reason="Durée invalide.";
   else {d._equipment=eq;d._start=start;d._end=end;d._completed=done;}
  }
  (reason?errors:valid).push({line:row.line,data:d,reason});
 }
 return {kind,valid,errors,total:rows.length};
}
function renderCsvPreview(){
 const p=pendingCsvImport;if(!p)return;$("csvImportTitle").textContent=p.kind==="equipment"?"Importer des équipements":"Importer dans le registre principal";
 $("csvImportSummary").textContent=p.total+" ligne(s) analysée(s) · "+p.valid.length+" valide(s) · "+p.errors.length+" rejetée(s).";
 const rows=[...p.valid.map(x=>({line:x.line,result:"Prête à importer",reason:"—"})),...p.errors.map(x=>({line:x.line,result:"Rejetée",reason:x.reason}))].sort((a,b)=>a.line-b.line);
 $("csvImportPreview").innerHTML='<table><thead><tr><th>Ligne CSV</th><th>Résultat</th><th>Motif</th></tr></thead><tbody>'+rows.map(x=>'<tr><td>'+x.line+'</td><td>'+esc(x.result)+'</td><td>'+esc(x.reason)+'</td></tr>').join("")+'</tbody></table>';
 $("confirmCsvImport").disabled=!p.valid.length;
}
function closeCsvImport(){if($("csvImportDialog").open)$("csvImportDialog").close();pendingCsvImport=null;}
function confirmCsvImport(){
 const p=pendingCsvImport;if(!p||!p.valid.length)return;const now=new Date().toISOString(),importBatchId=localId();let imported=0;
 for(const row of p.valid){const d=row.data;
  if(p.kind==="equipment"){
   const e={id:localId(),equipment_ref:nextReadableReference("EQ"),code:d.code,name:d.name,company_id:d._company.id,department:d._structure.name,structure_id:d._structure.id,location:d.location||"",manufacturer:d.manufacturer||"",serial:d.serial||"",equipment_type:d.equipment_type||"process",status:d.status||"Disponible",source:"csv_import",import_batch_id:importBatchId,created_at:now,cleaning_tracking_started_at:(d.cleaning_tracking_started_at?csvDate(d.cleaning_tracking_started_at):new Date(now)).toISOString(),updated_at:now};
   db.equipment.push(e);audit("CSV_IMPORT_CREATE","equipment",e.id,"Création par import CSV de l’équipement "+e.code,null,{...e});
  }else{
   const eq=d._equipment,start=d._start,done=d._completed,duration=d.duration_minutes===""?null:Number(d.duration_minutes);
   const completed=done&&Number.isFinite(duration)&&duration>=0,end=completed?d._end:null;
   const e={id:localId(),operation_code:nextOperationCode(now,eq.company_id),equipment_id:eq.id,equipment_code:eq.code,equipment_name:eq.name,equipment_type:eq.equipment_type||"process",company_id:eq.company_id,structure_id:eq.structure_id,department:eq.department,type:d.type,performed_at:start.toISOString(),operation_start_at:start.toISOString(),operation_end_at:end?.toISOString()||null,operation_completed:completed,operation_duration_minutes:completed?duration:null,declaration_at:now,actual_performed_at:start.toISOString(),system_entered_at:now,created_at:now,source:"csv_import",import_batch_id:importBatchId,created_by_id:currentUser.id,created_by_name:currentUser.full_name,declared_by_id:currentUser.id,declared_by_name:currentUser.full_name,realizer_name:currentUser.full_name,product:d.product||"",batch:d.batch||"",initial_status:d.initial_status||"Sans objet",final_status:d.final_status||"Sans objet",description:d.description,observation:d.observation||"",attachment_ref:d.attachment_ref||"",cleaning_subtype:d.cleaning_subtype||"",late_entry:true,late_justification:"Import CSV du "+new Date(now).toLocaleDateString("fr-FR"),status:"Brouillon",workflow_stage:"realization",verification_exempt:false,realization_signed_at:null,realization_signed_by:null,realization_signed_by_id:null,verified_at:null,verified_by:null,verified_by_id:null,verified_by_qa_at:null,verified_by_qa:null,verified_by_qa_id:null,attachment:null};
   db.entries.unshift(e);audit("CSV_IMPORT_CREATE","entries",e.id,"Création par import CSV de l’opération "+e.operation_code,null,{...e});
  }imported++;
 }
 saveDB();closeCsvImport();refreshAll();toast(imported+" enregistrement(s) importé(s). Les opérations restent à signer.");
}
