/**
 * QUALEXA DEVI v1.33 — Formation, habilitation à la tâche et assistance.
 * L'affectation ne confère jamais une habilitation CORE.
 */
export const TRAINING_TYPES=["Initiale","Périodique","Après changement","Remise à niveau"];
export function createTrainingRecord({title,objective,targetRole,type,owner,dueDate,at=new Date().toISOString()}={}) {
 if(![title,objective,targetRole,owner,dueDate].every(v=>String(v??"").trim())) throw new Error("Informations de formation obligatoires.");
 if(!TRAINING_TYPES.includes(type)||!Number.isFinite(Date.parse(dueDate))) throw new Error("Type ou échéance invalide.");
 return {id:crypto.randomUUID(),title,objective,targetRole,type,owner,dueDate,status:"À planifier",createdAt:at,participants:[],materials:[],history:[{action:"Formation créée",at}]};
}
export function assignTraining(record,{userId,assignedBy,at=new Date().toISOString()}={}) {
 if(!record||record.status==="Clôturée") throw new Error("Formation indisponible.");
 if(!String(userId??"").trim()||!String(assignedBy??"").trim()) throw new Error("Utilisateur et auteur de l'affectation obligatoires.");
 if(record.participants.some(p=>p.userId===userId)) throw new Error("Utilisateur déjà affecté.");
 return {...record,status:"En cours",participants:[...record.participants,{userId,assignedBy,status:"Affectée",assignedAt:at,completion:null}],history:[...record.history,{action:"Formation affectée",userId,at}]};
}
export function recordTrainingCompletion(record,userId,{completedBy,evidence,result,at=new Date().toISOString()}={}) {
 const index=record?.participants?.findIndex(p=>p.userId===userId)??-1;
 if(index<0) throw new Error("Participant non affecté.");
 if(!String(completedBy??"").trim()||!String(evidence??"").trim()||!["Réussi","À renouveler"].includes(result)) throw new Error("Résultat, preuve et évaluateur obligatoires.");
 const participants=record.participants.map((p,i)=>i===index?{...p,status:result==="Réussi"?"Terminée":"À renouveler",completion:{completedBy,evidence,result,at}}:p);
 return {...record,participants,status:participants.every(p=>p.status==="Terminée")?"Clôturée":"En cours",history:[...record.history,{action:"Résultat de formation enregistré",userId,result,at}]};
}
export function supportTicket({subject,description,requester,priority="Normale",at=new Date().toISOString()}={}) {
 if(![subject,description,requester].every(v=>String(v??"").trim())) throw new Error("Sujet, description et demandeur obligatoires.");
 if(!["Basse","Normale","Haute","Critique"].includes(priority)) throw new Error("Priorité invalide.");
 return {id:crypto.randomUUID(),subject,description,requester,priority,status:"Ouvert",createdAt:at,assignedTo:null,resolution:null,history:[{action:"Demande créée",at}]};
}
