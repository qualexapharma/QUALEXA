import test from "node:test";
import assert from "node:assert/strict";
import { createCorePeopleServices } from "../../src/core/people/people-service.js";

function fixture() {
  const calls = [];
  const repository = Object.fromEntries([
    "getProfile","updateProfile","uploadAvatar","listMessages","sendMessage",
    "markMessageRead","listNotifications","markNotificationRead"
  ].map(method => [method, async value => { calls.push({method,value}); return {ok:true,method,value}; }]));
  let context = {user:{id:"user-1",email:"user@example.com"},company:{id:"company-1"}};
  return {calls,repository,getContext:()=>context,setContext:value=>{context=value;}};
}

test("profile update accepts only user-editable fields and derives identity from CORE",async()=>{
  const f=fixture(),service=createCorePeopleServices(f);
  await service.profile.update({phone:"+33123456789",visibility:"network",language:"fr",timeZone:"Europe/Paris",firstName:"Forged",lastName:"Identity",role:"admin",userId:"attacker"});
  assert.equal(f.calls[0].value.userId,"user-1");
  assert.equal(f.calls[0].value.companyId,"company-1");
  assert.deepEqual(f.calls[0].value.profile,{phone:"+33123456789",linkedinUrl:"",headline:"",bio:"",language:"fr",timeZone:"Europe/Paris",visibility:"network"});
  assert.equal("firstName" in f.calls[0].value.profile,false);
  assert.equal("role" in f.calls[0].value.profile,false);
});

test("profile rejects invalid visibility, language and LinkedIn URL",async()=>{
  const service=createCorePeopleServices(fixture());
  await assert.rejects(service.profile.update({visibility:"public"}),/CORE_PROFILE_VISIBILITY_INVALID/);
  await assert.rejects(service.profile.update({language:"xx"}),/CORE_PROFILE_LANGUAGE_INVALID/);
  await assert.rejects(service.profile.update({linkedinUrl:"http://example.com"}),/CORE_PROFILE_LINKEDIN_INVALID/);
});

test("avatar is restricted by MIME type and size",async()=>{
  const service=createCorePeopleServices(fixture());
  await assert.rejects(service.profile.uploadAvatar({type:"image/svg+xml",size:100}),/CORE_AVATAR_TYPE_INVALID/);
  await assert.rejects(service.profile.uploadAvatar({type:"image/png",size:3*1024*1024}),/CORE_AVATAR_SIZE_INVALID/);
});

test("unauthenticated calls fail closed",async()=>{
  const f=fixture();f.setContext(null);
  const service=createCorePeopleServices(f);
  await assert.rejects(service.profile.get(),/CORE_AUTHENTICATED_USER_REQUIRED/);
  assert.equal(f.calls.length,0);
});

test("inbox and sent folders are scoped to authenticated user",async()=>{
  const f=fixture(),service=createCorePeopleServices(f);
  await service.messaging.listInbox({page:2,pageSize:10});
  await service.messaging.listSent();
  assert.deepEqual(f.calls.map(x=>x.value),[
    {userId:"user-1",companyId:"company-1",folder:"inbox",pagination:{page:2,pageSize:10}},
    {userId:"user-1",companyId:"company-1",folder:"sent",pagination:{page:1,pageSize:20}}
  ]);
});

test("send derives sender from CORE and validates recipient and content",async()=>{
  const f=fixture(),service=createCorePeopleServices(f);
  await service.messaging.send({recipientEmail:"DEST@example.com",subject:"Bonjour",body:"Message",senderId:"spoofed"});
  assert.deepEqual(f.calls[0].value,{senderId:"user-1",senderCompanyId:"company-1",recipientEmail:"dest@example.com",subject:"Bonjour",body:"Message"});
  await assert.rejects(service.messaging.send({recipientEmail:"bad",subject:"x",body:"y"}),/CORE_MESSAGE_RECIPIENT_INVALID/);
});

test("message and notification reads always carry authenticated owner id",async()=>{
  const f=fixture(),service=createCorePeopleServices(f);
  await service.messaging.markRead("m-1");
  await service.notifications.markRead("n-1");
  assert.deepEqual(f.calls.map(x=>x.value),[
    {userId:"user-1",companyId:"company-1",messageId:"m-1"},
    {userId:"user-1",companyId:"company-1",notificationId:"n-1"}
  ]);
});

test("pagination is bounded",async()=>{
  const service=createCorePeopleServices(fixture());
  await assert.rejects(service.messaging.listInbox({page:1,pageSize:101}),/CORE_INVALID_PAGINATION/);
});

test("repository incomplet est refusé dès la construction du service",()=>{
  const f=fixture();
  delete f.repository.sendMessage;
  assert.throws(()=>createCorePeopleServices(f),/CORE_PEOPLE_REPOSITORY_INCOMPLETE:sendMessage/);
});
