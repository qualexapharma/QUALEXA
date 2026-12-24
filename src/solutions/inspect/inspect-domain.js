/**
 * Q-INSPECT — règles métier indépendantes de l'interface.
 * Les modèles sont versionnés et copiés dans chaque réalisation pour préserver
 * le contexte historique même si le modèle est modifié ultérieurement.
 */
export const INSPECT_TYPES = Object.freeze({ AUDIT:"audit", INSPECTION:"inspection" });
export const INSPECT_STATUSES = Object.freeze(["draft","in_progress","completed","closed"]);
export const FINDING_LEVELS = Object.freeze(["critical","major","minor","observation"]);
export const CHECKLIST_MODES = Object.freeze(["standard","free"]);

export function normalizeChecklist(input = {}) {
  const mode = CHECKLIST_MODES.includes(input.mode) ? input.mode : "free";
  const chapters = Array.isArray(input.chapters) ? input.chapters : [];
  return {
    id: String(input.id || ""),
    title: String(input.title || "").trim(),
    mode,
    type: input.type === "audit" ? "audit" : input.type === "inspection" ? "inspection" : "both",
    version: Math.max(1, Number(input.version) || 1),
    columns: (Array.isArray(input.columns) ? input.columns : ["Point de contrôle","Constat","Résultat","Commentaire"])
      .map(value => String(value || "").trim()).filter(Boolean),
    chapters: chapters.map((chapter,index)=>({
      id:String(chapter.id || `chapter-${index+1}`),
      title:String(chapter.title || `Chapitre ${index+1}`).trim(),
      items:(Array.isArray(chapter.items)?chapter.items:[]).map((item,itemIndex)=>({
        id:String(item.id || `item-${index+1}-${itemIndex+1}`),
        label:String(typeof item==="string"?item:item.label || "").trim()
      })).filter(item=>item.label)
    }))
  };
}

export function validateChecklist(input) {
  const model=normalizeChecklist(input);
  const errors=[];
  if(!model.title) errors.push("Le titre du modèle est obligatoire.");
  if(!model.columns.length) errors.push("Au moins une colonne est nécessaire.");
  // Les titres de colonnes doivent être uniques pour éviter toute ambiguïté de saisie.
  const normalizedColumns=model.columns.map(column=>column.toLocaleLowerCase("fr"));
  if(new Set(normalizedColumns).size!==normalizedColumns.length) errors.push("Les titres des colonnes doivent être uniques.");
  if(!model.chapters.length) errors.push("Ajoute au moins un chapitre.");
  if(model.chapters.some(chapter=>!chapter.title)) errors.push("Chaque chapitre doit avoir un titre.");
  // Un chapitre vide ne permet pas de réaliser une vérification exploitable.
  if(model.chapters.some(chapter=>chapter.items.length===0)) errors.push("Chaque chapitre doit contenir au moins un point de contrôle.");
  return {valid:errors.length===0,errors,model};
}

export function nextReference(type, year, existing=[]) {
  if(!Object.values(INSPECT_TYPES).includes(type)) throw new TypeError("INSPECT_TYPE_INVALID");
  const prefix=type==="audit"?"AUD":"INS";
  const pattern=new RegExp(`^${prefix}-${year}-(\\d{4})$`);
  const max=existing.reduce((value,item)=>{const match=pattern.exec(item.reference||"");return match?Math.max(value,Number(match[1])):value;},0);
  return `${prefix}-${year}-${String(max+1).padStart(4,"0")}`;
}

export function createRealization({type,model,metadata={},existing=[],now=new Date()}={}) {
  if(!Object.values(INSPECT_TYPES).includes(type)) throw new TypeError("INSPECT_TYPE_INVALID");
  const checked=validateChecklist(model);
  if(!checked.valid) throw Object.assign(new Error("CHECKLIST_INVALID"),{details:checked.errors});
  const year=now.getFullYear();
  return {
    id:globalThis.crypto?.randomUUID?.() || `qi-${now.getTime()}-${Math.random().toString(16).slice(2)}`,
    reference:nextReference(type,year,existing),
    type,status:"in_progress",createdAt:now.toISOString(),updatedAt:now.toISOString(),
    metadata:{site:String(metadata.site||""),location:String(metadata.location||""),auditor:String(metadata.auditor||""),date:String(metadata.date||now.toISOString().slice(0,10))},
    modelSnapshot:JSON.parse(JSON.stringify(checked.model)),
    responses:checked.model.chapters.flatMap(chapter=>chapter.items.map(item=>({itemId:item.id,chapterId:chapter.id,answer:"",finding:"",level:"",action:"",responsible:"",dueDate:"",resolved:false}))),
    history:[{at:now.toISOString(),event:"created",by:String(metadata.auditor||"Utilisateur")}]
  };
}
