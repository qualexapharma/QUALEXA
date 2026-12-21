/**
 * QUALEXA CORE — service transverse de notifications et de tâches.
 * Prototype local partagé par les solutions ; aucun moteur métier par solution.
 */
const KEY = "qualexa.core.notifications.v1";
const read = () => {
  try {
    const value = JSON.parse(globalThis.localStorage?.getItem(KEY) || "{}");
    return { notifications: Array.isArray(value.notifications) ? value.notifications : [], tasks: Array.isArray(value.tasks) ? value.tasks : [] };
  } catch {
    return { notifications: [], tasks: [] };
  }
};
const write = state => globalThis.localStorage?.setItem(KEY, JSON.stringify(state));
const clean = value => String(value ?? "").trim();

export function createNotificationService({ getContext = () => null, now = () => new Date() } = {}) {
  function assignTask(input = {}) {
    const context = getContext() || {};
    const assigneeId = clean(input.assigneeId);
    if (!assigneeId) throw new Error("Un utilisateur responsable doit être sélectionné.");
    const state = read();
    const at = now().toISOString();
    const task = {
      id: input.id || globalThis.crypto?.randomUUID?.() || `task-${Date.now()}`,
      solution: clean(input.solution) || "QUALEXA",
      entityType: clean(input.entityType) || "Action",
      entityId: clean(input.entityId),
      title: clean(input.title) || "Nouvelle tâche",
      description: clean(input.description),
      assigneeId,
      assigneeName: clean(input.assigneeName),
      companyId: clean(input.companyId || context.company?.id),
      createdById: clean(input.createdById || context.user?.id),
      createdByName: clean(input.createdByName || context.user?.full_name || context.user?.username),
      dueAt: clean(input.dueAt),
      status: "À faire",
      createdAt: at,
      updatedAt: at
    };
    state.tasks.push(task);
    state.notifications.push({
      id: globalThis.crypto?.randomUUID?.() || `notification-${Date.now()}`,
      userId: assigneeId,
      type: "TASK_ASSIGNED",
      title: "Nouvelle tâche attribuée",
      message: task.title,
      taskId: task.id,
      solution: task.solution,
      readAt: null,
      createdAt: at
    });
    write(state);
    if (typeof globalThis.dispatchEvent === "function" && typeof globalThis.CustomEvent === "function") {
      globalThis.dispatchEvent(new CustomEvent("qualexa:notification-created", {detail:{notification:structuredClone(state.notifications[state.notifications.length-1]),task:structuredClone(task)}}));
    }
    return structuredClone(task);
  }
  function notifyUser(input = {}) {
    const userId=clean(input.userId);if(!userId)throw new Error("Destinataire de notification obligatoire.");
    const state=read(),at=now().toISOString();
    const notificationId=input.id||globalThis.crypto?.randomUUID?.()||"notification-"+Date.now();const existing=state.notifications.find(item=>item.id===notificationId);if(existing)return structuredClone(existing);const notification={id:notificationId,userId,type:clean(input.type)||"REMINDER",title:clean(input.title)||"Rappel QUALEXA",message:clean(input.message),solution:clean(input.solution)||"QUALEXA",entityId:clean(input.entityId),readAt:null,createdAt:at};
    state.notifications.push(notification);write(state);
    if(typeof globalThis.dispatchEvent==="function"&&typeof globalThis.CustomEvent==="function")globalThis.dispatchEvent(new CustomEvent("qualexa:notification-created",{detail:{notification:structuredClone(notification)}}));
    return structuredClone(notification);
  }
  function updateTaskStatus(taskId,{status,actor="Utilisateur QUALEXA"}={}) {
    const state=read(),task=state.tasks.find(item=>item.id===taskId);if(!task)return null;
    const at=now().toISOString(),next=clean(status);if(!next)throw new Error("Statut de tâche obligatoire.");
    task.status=next;task.updatedAt=at;task.history??=[];task.history.push({at,actor:clean(actor),action:"STATUS_UPDATED",status:next});
    write(state);return structuredClone(task);
  }
  function listTasks(userId) {
    const id = clean(userId);
    return read().tasks.filter(task => !id || task.assigneeId === id).map(task => structuredClone(task));
  }
  function listNotifications(userId) {
    const id = clean(userId);
    return read().notifications.filter(item => !id || item.userId === id).map(item => structuredClone(item));
  }
  function markNotificationRead(id, userId) {
    const state = read();
    const item = state.notifications.find(x => x.id === id && (!userId || x.userId === userId));
    if (!item) return null;
    item.readAt = now().toISOString();
    write(state);
    return structuredClone(item);
  }
  return Object.freeze({ assignTask, notifyUser, updateTaskStatus, listTasks, listNotifications, markNotificationRead });
}
