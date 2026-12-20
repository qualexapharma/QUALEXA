/** DEVI 1.28 — Matrice RBAC de référence, à alimenter par QUALEXA CORE. */
export const DEVI_PERMISSIONS=Object.freeze({
"declarant":["event:create","event:read-own","event:complete-request"],
"responsable":["event:create","event:read-scope","event:qualify-request"],
"investigateur":["deviation:read-assigned","investigation:write","cause:propose"],
"action-owner":["action:read-assigned","action:execute","action:request-extension"],
"aq-operationnel":["event:read-scope","incident:qualify","deviation:read-scope","risk:assess","impact:assess","containment:verify","investigation:write","cause:confirm","action:create","effectiveness:verify"],
"aq-manager":["deviation:read-scope","workflow:approve","configuration:approve","deviation:close","deviation:reopen"],
"aq-admin":["configuration:write","configuration:activate","permissions:review"],
"qualexa-admin":["tenant:configure","integration:configure"]
});
export function hasPermission(role,permission){return (DEVI_PERMISSIONS[role]||[]).includes(permission)}
export function authorize({roles=[],permission,companyId,resourceCompanyId,allowedStructures=[],resourceStructureId}={}){if(!permission||!roles.some(r=>hasPermission(r,permission)))return {allowed:false,reason:"Permission absente."};if(resourceCompanyId&&companyId!==resourceCompanyId)return {allowed:false,reason:"Périmètre entreprise non autorisé."};if(resourceStructureId&&allowedStructures.length&&!allowedStructures.includes(resourceStructureId))return {allowed:false,reason:"Structure hors périmètre autorisé."};return {allowed:true,reason:"Permission et périmètre satisfaits."}}
export function canApprove({actorId,requesterId,roles=[],permission="workflow:approve"}={}){if(!actorId||!requesterId||actorId===requesterId)return false;return roles.some(r=>hasPermission(r,permission))}
