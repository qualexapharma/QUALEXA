import test from "node:test";
import assert from "node:assert/strict";
import {createNotificationService} from "../../src/core/notifications/notification-service.js";

test("une tâche attribuée est visible dans la liste du responsable et crée une notification CORE",()=>{
 const original=globalThis.localStorage;
 const values=new Map();
 globalThis.localStorage={getItem:key=>values.get(key)||null,setItem:(key,value)=>values.set(key,value)};
 try{
  const service=createNotificationService({getContext:()=>({user:{id:"u-1",full_name:"AQ"},company:{id:"co-1"}}),now:()=>new Date("2026-12-20T12:00:00.000Z")});
  const task=service.assignTask({solution:"DEVI",entityType:"Action immédiate",title:"Isoler le lot",assigneeId:"u-2",assigneeName:"Opérateur",dueAt:"2026-12-21"});
  assert.equal(service.listTasks("u-2")[0].id,task.id);
  assert.equal(service.listTasks("u-1").length,0);
  assert.equal(service.listNotifications("u-2")[0].taskId,task.id);
  assert.equal(service.listNotifications("u-1").length,0);
 } finally {globalThis.localStorage=original}
});
