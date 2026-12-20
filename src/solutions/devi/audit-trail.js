/** QUALEXA DEVI 1.23 — Journal métier local. Le hachage léger détecte des altérations accidentelles, mais ne constitue pas une protection inviolable ni un audit trail GxP. */
const digest=s=>{let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return(h>>>0).toString(16).padStart(8,"0")};
export function appendAuditEntry(entries,{entityType,entityId,action,actor,reason="",oldValue=null,newValue=null,at=new Date().toISOString()}={}){
 if(!Array.isArray(entries)||![entityType,entityId,action,actor].every(v=>String(v??"").trim()))throw new Error("Type, identifiant, action et acteur obligatoires.");
 const previous=entries.at(-1)||null,payload={sequence:entries.length+1,at,entityType,entityId,action,actor,reason:String(reason||""),oldValue:structuredClone(oldValue),newValue:structuredClone(newValue),previousHash:previous?.hash||"GENESIS"};
 return [...entries,{...payload,hash:digest(JSON.stringify(payload))}];
}
export function verifyAuditChain(entries){
 if(!Array.isArray(entries))return{valid:false,index:0,reason:"Format invalide"};let previous="GENESIS";
 for(let i=0;i<entries.length;i++){const{hash,...payload}=entries[i];if(payload.sequence!==i+1||payload.previousHash!==previous||digest(JSON.stringify(payload))!==hash)return{valid:false,index:i,reason:"Rupture ou altération détectée"};previous=hash}
 return{valid:true,count:entries.length,lastHash:previous};
}
export function filterAuditEntries(entries,{entityId,actor,action,from,to}={}){return(entries||[]).filter(e=>(!entityId||e.entityId===entityId)&&(!actor||e.actor===actor)&&(!action||e.action===action)&&(!from||e.at>=from)&&(!to||e.at<=to))}
