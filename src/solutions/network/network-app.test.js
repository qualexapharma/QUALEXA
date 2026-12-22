/**
 * Tests unitaires du socle NETWORK et de son adaptateur CORE.
 * Les scénarios serveur restent couverts lorsque les API persistantes seront disponibles.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { mountNetwork, NETWORK_VERSION, getNetworkSearchResultTarget, getNetworkCommunityActionState, formatNetworkDirectoryValue, isNetworkRecordClosed, getNetworkDashboardServiceState, summarizeNetworkOpportunityRecords } from "./network-app.js";
import { createNetworkCoreAdapter } from "./network-core-adapter.js";
import { createNetworkSearchAdapter, createNetworkContextAdapter, createNetworkPreferencesAdapter, createNetworkDirectoryAdapter, createNetworkMissionAdapter, createNetworkRequestAdapter, createNetworkJobAdapter, createNetworkProfileAdapter, createNetworkMessagingAdapter, createNetworkCommunityAdapter } from "./network-service-contracts.js";

test("NETWORK expose la version fonctionnelle 2.7.0", () => {
  assert.equal(NETWORK_VERSION, "2.7.0");
});

test("NETWORK community profiles derive the correct membership and registration actions", () => {
  assert.deepEqual(getNetworkCommunityActionState("groups", {}), {
    actionName: "join", label: "Rejoindre le groupe"
  });
  assert.deepEqual(getNetworkCommunityActionState("groups", { membershipStatus: "member" }), {
    actionName: "leave", label: "Quitter le groupe"
  });
  assert.deepEqual(getNetworkCommunityActionState("events", {}), {
    actionName: "register", label: "S'inscrire à l'événement"
  });
  assert.deepEqual(getNetworkCommunityActionState("events", { registrationStatus: "confirmed" }), {
    actionName: "unregister", label: "Annuler mon inscription"
  });
  assert.deepEqual(getNetworkCommunityActionState("events", { participationStatus: "attending" }), {
    actionName: "unregister", label: "Annuler mon inscription"
  });
});

test("NETWORK bloque les candidatures et réponses pour tous les statuts terminaux connus", () => {
  for (const status of ["closed", "CLOSED", "cancelled", "completed", "filled", "  Filled  "]) {
    assert.equal(isNetworkRecordClosed(status), true, status);
  }
  for (const status of ["open", "published", "active", "", null, undefined]) {
    assert.equal(isNetworkRecordClosed(status), false, String(status));
  }
});

test("NETWORK directory value formatter handles structured values", () => {
  assert.equal(formatNetworkDirectoryValue(["GMP", { name: "ISO 17025" }, { title: "Microbiologie" }]), "GMP · ISO 17025 · Microbiologie");
  assert.equal(formatNetworkDirectoryValue({ description: "Analyses physico-chimiques" }), "Analyses physico-chimiques");
  assert.equal(formatNetworkDirectoryValue([{ label: "GMP" }, { reference: "ISO 17025" }, { description: "Microbiologie" }]), "GMP · ISO 17025 · Microbiologie");
  assert.equal(formatNetworkDirectoryValue({ unknown: "ignored" }), "");
  assert.equal(formatNetworkDirectoryValue(null), "");
});

test("NETWORK global search resolves supported business result types", () => {
  assert.deepEqual(getNetworkSearchResultTarget({ id: "company-1", type: "company" }), {
    dataKey: "companyId", label: "Consulter l'entreprise →", id: "company-1"
  });
  assert.equal(getNetworkSearchResultTarget({ id: "expert-1", category: "expert" }).dataKey, "expertId");
  assert.equal(getNetworkSearchResultTarget({ id: "supplier-1", type: "supplier" }).dataKey, "supplierId");
  assert.equal(getNetworkSearchResultTarget({ id: "lab-1", type: "laboratory" }).dataKey, "laboratoryId");
  assert.equal(getNetworkSearchResultTarget({ id: "mission-1", type: "mission" }).dataKey, "missionId");
  assert.equal(getNetworkSearchResultTarget({ id: "job-1", type: "job" }).dataKey, "jobId");
  assert.equal(getNetworkSearchResultTarget({ type: "company" }), null);
  assert.equal(getNetworkSearchResultTarget({ id: "other-1", type: "unknown" }), null);
});

test("NETWORK expose une recherche globale sans fabriquer de résultats", async () => {
  const search = createNetworkSearchAdapter({
    search: async ({ query, pagination }) => ({
      items: [{ title: `Résultat pour ${query}`, category: "expert" }],
      pagination
    }),
    getSuggestions: async () => []
  });
  const result = await search.search("validation", {}, { page: 1, pageSize: 20 });
  assert.equal(result.items[0].title, "Résultat pour validation");
  assert.deepEqual(result.pagination, { page: 1, pageSize: 20 });
});

test("NETWORK refuse un conteneur DOM invalide", () => {
  assert.throws(() => mountNetwork(null), {
    name: "TypeError",
    message: "QUALEXA NETWORK nécessite un conteneur DOM valide."
  });
});

test("CORE adapter exige une identité fournie par CORE", () => {
  const core = createNetworkCoreAdapter({ getContext: () => null });
  assert.throws(() => core.getExecutionContext(), { message: "CORE_IDENTITY_CONTEXT_REQUIRED" });
});

test("CORE adapter filtre les notifications sur l'identité authentifiée", () => {
  const core = createNetworkCoreAdapter({
    getContext: () => ({ user: { id: "user-1" } }),
    notifications: {
      listNotifications: () => [
        { id: "n1", userId: "user-1", title: "Visible" },
        { id: "n2", userId: "user-2", title: "Privée" }
      ]
    }
  });
  assert.deepEqual(core.getNotifications().map(item => item.id), ["n1"]);
});

test("CORE adapter marque une notification pour l'utilisateur courant", () => {
  const calls = [];
  const core = createNetworkCoreAdapter({
    getContext: () => ({ user: { id: "user-1" } }),
    notifications: {
      listNotifications: () => [{ id: "n1", userId: "user-1", readAt: null }],
      markNotificationRead: (id, userId) => {
        calls.push({ id, userId });
        return { id, userId, readAt: "2026-12-21T00:00:00.000Z" };
      }
    }
  });
  assert.equal(core.markAllNotificationsAsRead(), 1);
  assert.deepEqual(calls, [{ id: "n1", userId: "user-1" }]);
});

test("CORE adapter ne simule pas CONNECT lorsque le service est absent", () => {
  const core = createNetworkCoreAdapter({ getContext: () => ({ user: { id: "user-1" } }) });
  assert.equal(core.openConnect(), false);
});

test("NETWORK search adapter validates query and pagination before calling the API", async () => {
  const calls = [];
  const search = createNetworkSearchAdapter({
    search: payload => { calls.push(payload); return { items: [] }; },
    getSuggestions: () => []
  });
  await search.search("validation nettoyage", { type: "experts" }, { page: 2, pageSize: 10 });
  assert.equal(calls[0].query, "validation nettoyage");
  assert.deepEqual(calls[0].pagination, { page: 2, pageSize: 10 });
  assert.throws(() => search.search("", {}), { message: "NETWORK_SEARCH_QUERY_REQUIRED" });
  assert.throws(() => search.search("test", {}, { page: 0 }), { message: "NETWORK_INVALID_PAGINATION" });
});

test("NETWORK preferences adapter rejects non-object payloads", () => {
  const preferences = createNetworkPreferencesAdapter({ get: () => ({}), update: payload => payload });
  assert.throws(() => preferences.update(null), { message: "NETWORK_PREFERENCES_INVALID" });
  assert.throws(() => preferences.update(["fr"]), { message: "NETWORK_PREFERENCES_INVALID" });
});

test("NETWORK context adapter delegates context selection to CORE", async () => {
  const calls = [];
  const contexts = createNetworkContextAdapter({
    getAvailableContexts: () => [{ id: "org-1" }],
    setActiveContext: payload => { calls.push(payload); return true; }
  });
  assert.deepEqual(contexts.getAvailableContexts(), [{ id: "org-1" }]);
  assert.equal(await contexts.setActiveContext("org-1"), true);
  assert.deepEqual(calls, [{ contextId: "org-1" }]);
  assert.throws(() => contexts.setActiveContext(" "), { message: "NETWORK_CONTEXT_ID_REQUIRED" });
});

test("NETWORK preferences adapter requires a real persistence service", async () => {
  const calls = [];
  const preferences = createNetworkPreferencesAdapter({
    get: () => ({ language: "fr" }),
    update: payload => { calls.push(payload); return payload.preferences; }
  });
  assert.deepEqual(preferences.get(), { language: "fr" });
  assert.deepEqual(await preferences.update({ language: "en" }), { language: "en" });
  assert.deepEqual(calls, [{ preferences: { language: "en" } }]);
  assert.throws(() => createNetworkPreferencesAdapter(null).get(), {
    message: "NETWORK_SERVICE_UNAVAILABLE:NETWORK_PREFERENCES.get"
  });
});

test("NETWORK directory adapter validates filters and delegates paginated reads", async () => {
  const calls = [];
  const directory = createNetworkDirectoryAdapter({
    list: payload => { calls.push(payload); return { items: [{ id: "company-1", name: "Laboratoire Exemple" }] }; },
    getById: payload => ({ id: payload.id })
  }, "companies");
  const result = await directory.list({ country: "DZ" }, { page: 2, pageSize: 10 });
  assert.equal(result.items[0].name, "Laboratoire Exemple");
  assert.deepEqual(calls[0], { filters: { country: "DZ" }, pagination: { page: 2, pageSize: 10 } });
  assert.deepEqual(await directory.getById("company-1"), { id: "company-1" });
  assert.throws(() => directory.list([]), { message: "NETWORK_DIRECTORY_FILTERS_INVALID" });
  assert.throws(() => directory.getById(" "), { message: "NETWORK_DIRECTORY_ID_REQUIRED" });
});

test("NETWORK directory adapter fails closed when company service is absent", () => {
  const directory = createNetworkDirectoryAdapter(null, "companies");
  assert.throws(() => directory.list({}), { message: "NETWORK_SERVICE_UNAVAILABLE:companies.list" });
});

test("NETWORK groups and events use isolated persistent directory services", async () => {
  const calls = [];
  const groups = createNetworkDirectoryAdapter({
    list: payload => { calls.push(["groups", payload]); return { items: [{ id: "group-1", name: "Qualité pharmaceutique" }] }; },
    getById: ({ id }) => ({ id, name: "Qualité pharmaceutique" })
  }, "groups");
  const events = createNetworkDirectoryAdapter({
    list: payload => { calls.push(["events", payload]); return { items: [{ id: "event-1", title: "Congrès qualité" }] }; },
    getById: ({ id }) => ({ id, title: "Congrès qualité" })
  }, "events");
  assert.equal((await groups.list({ query: "qualité" })).items[0].id, "group-1");
  assert.equal((await events.list({ country: "DZ" })).items[0].id, "event-1");
  assert.equal((await groups.getById("group-1")).name, "Qualité pharmaceutique");
  assert.equal((await events.getById("event-1")).title, "Congrès qualité");
  assert.equal(calls[0][0], "groups");
  assert.equal(calls[1][0], "events");
  assert.throws(() => createNetworkDirectoryAdapter(null, "groups").list({}), {
    message: "NETWORK_SERVICE_UNAVAILABLE:groups.list"
  });
  assert.throws(() => createNetworkDirectoryAdapter(null, "events").list({}), {
    message: "NETWORK_SERVICE_UNAVAILABLE:events.list"
  });
});

test("NETWORK community adapter delegates group membership and event registration", async () => {
  const calls = [];
  const groups = createNetworkCommunityAdapter({
    join: payload => { calls.push(["join", payload]); return { joined: true }; },
    leave: payload => { calls.push(["leave", payload]); return { left: true }; }
  }, "groups");
  const events = createNetworkCommunityAdapter({
    register: payload => { calls.push(["register", payload]); return { registered: true }; },
    unregister: payload => { calls.push(["unregister", payload]); return { unregistered: true }; }
  }, "events");
  assert.deepEqual(await groups.join("group-1"), { joined: true });
  assert.deepEqual(await groups.leave("group-1"), { left: true });
  assert.deepEqual(await events.register("event-1"), { registered: true });
  assert.deepEqual(await events.unregister("event-1"), { unregistered: true });
  assert.deepEqual(calls, [
    ["join", { id: "group-1" }],
    ["leave", { id: "group-1" }],
    ["register", { id: "event-1" }],
    ["unregister", { id: "event-1" }]
  ]);
  assert.throws(() => groups.join(" "), { message: "NETWORK_COMMUNITY_ID_REQUIRED" });
  assert.throws(() => groups.register("group-1"), { message: "NETWORK_COMMUNITY_ACTION_INVALID" });
  assert.throws(() => createNetworkCommunityAdapter(null, "groups").join("group-1"), {
    message: "NETWORK_SERVICE_UNAVAILABLE:groups.join"
  });
  assert.throws(() => createNetworkCommunityAdapter(null, "events").register("event-1"), {
    message: "NETWORK_SERVICE_UNAVAILABLE:events.register"
  });
});

test("NETWORK company directory detail requires a non-empty identifier", () => {
  const directory = createNetworkDirectoryAdapter({
    list: () => ({ items: [] }),
    getById: ({ id }) => ({ id, name: "Société test" })
  }, "companies");
  assert.throws(() => directory.getById(""), { message: "NETWORK_DIRECTORY_ID_REQUIRED" });
});

test("NETWORK experts directory delegates profile reads to the experts service", async () => {
  const calls = [];
  const directory = createNetworkDirectoryAdapter({
    list: payload => { calls.push(payload); return { items: [{ id: "expert-1" }] }; },
    getById: payload => { calls.push(payload); return { id: payload.id, name: "Expert Exemple" }; }
  }, "experts");
  const result = await directory.list({ specialty: "Qualité" }, { page: 1, pageSize: 20 });
  assert.equal(result.items[0].id, "expert-1");
  assert.deepEqual(await directory.getById("expert-1"), { id: "expert-1", name: "Expert Exemple" });
  assert.deepEqual(calls[1], { id: "expert-1" });
});

test("NETWORK suppliers directory delegates filters and profile reads", async () => {
  const calls = [];
  const directory = createNetworkDirectoryAdapter({ list: payload => { calls.push(payload); return { items: [{ id: "supplier-1" }] }; }, getById: payload => { calls.push(payload); return { id: payload.id, name: "Fournisseur Exemple" }; } }, "suppliers");
  const result = await directory.list({ category: "raw-materials", country: "DZ" }, { page: 1, pageSize: 20 });
  assert.equal(result.items[0].id, "supplier-1");
  assert.deepEqual(await directory.getById("supplier-1"), { id: "supplier-1", name: "Fournisseur Exemple" });
  assert.deepEqual(calls[0].filters, { category: "raw-materials", country: "DZ" });
  assert.deepEqual(calls[1], { id: "supplier-1" });
});

test("NETWORK laboratories directory delegates filters and profile reads", async () => {
  const calls = [];
  const directory = createNetworkDirectoryAdapter({ list: payload => { calls.push(payload); return { items: [{ id: "lab-1" }] }; }, getById: payload => { calls.push(payload); return { id: payload.id, name: "Laboratoire Exemple" }; } }, "laboratories");
  const result = await directory.list({ category: "microbiology", country: "DZ" }, { page: 1, pageSize: 20 });
  assert.equal(result.items[0].id, "lab-1");
  assert.deepEqual(await directory.getById("lab-1"), { id: "lab-1", name: "Laboratoire Exemple" });
  assert.deepEqual(calls[0].filters, { category: "microbiology", country: "DZ" });
  assert.deepEqual(calls[1], { id: "lab-1" });
});


test("NETWORK mission adapter validates publication and delegates applications", async () => {
  const calls = [];
  const adapter = createNetworkMissionAdapter({
    list: payload => { calls.push(["list", payload]); return { items: [{ id: "mission-1" }] }; },
    getById: payload => { calls.push(["get", payload]); return { id: payload.id, title: "Validation process" }; },
    create: payload => { calls.push(["create", payload]); return { id: "mission-2", ...payload.mission }; },
    apply: payload => { calls.push(["apply", payload]); return { applicationId: "application-1" }; }
  });
  const listed = await adapter.list({ category: "quality" }, { page: 1, pageSize: 10 });
  assert.equal(listed.items[0].id, "mission-1");
  assert.deepEqual(await adapter.getById("mission-1"), { id: "mission-1", title: "Validation process" });
  assert.equal((await adapter.create({ title: "Validation", description: "Mission description" })).id, "mission-2");
  await adapter.apply("mission-1", "Je souhaite candidater.");
  assert.deepEqual(calls[3], ["apply", { missionId: "mission-1", message: "Je souhaite candidater." }]);
  assert.throws(() => adapter.create({ title: "Sans description" }), { message: "NETWORK_MISSION_REQUIRED_FIELDS" });
  assert.throws(() => adapter.getById(" "), { message: "NETWORK_MISSION_ID_REQUIRED" });
});

test("NETWORK mission adapter fails closed without a mission service", () => {
  const adapter = createNetworkMissionAdapter(null);
  assert.throws(() => adapter.list({}), { message: "NETWORK_SERVICE_UNAVAILABLE:missions.list" });
  assert.throws(() => adapter.apply("mission-1"), { message: "NETWORK_SERVICE_UNAVAILABLE:missions.apply" });
});


test("NETWORK request adapter validates consultation and quotation workflows", async () => {
  const calls = [];
  const adapter = createNetworkRequestAdapter({
    list: payload => { calls.push(["list", payload]); return { items: [{ id: "request-1" }] }; },
    getById: payload => { calls.push(["get", payload]); return { id: payload.id, title: "Demande de devis" }; },
    create: payload => { calls.push(["create", payload]); return { id: "request-2", ...payload.request }; },
    respond: payload => { calls.push(["respond", payload]); return { responseId: "response-1" }; }
  }, "quotes");
  const listed = await adapter.list({ status: "open" }, { page: 1, pageSize: 10 });
  assert.equal(listed.items[0].id, "request-1");
  assert.deepEqual(await adapter.getById("request-1"), { id: "request-1", title: "Demande de devis" });
  assert.equal((await adapter.create({ title: "Devis API", description: "Besoin de matières premières" })).id, "request-2");
  await adapter.respond("request-1", { message: "Offre disponible", amount: "100 EUR" });
  assert.deepEqual(calls[3], ["respond", { requestId: "request-1", response: { message: "Offre disponible", amount: "100 EUR" } }]);
  assert.throws(() => adapter.create({ title: "Sans description" }), { message: "NETWORK_REQUEST_REQUIRED_FIELDS" });
  assert.throws(() => adapter.getById(" "), { message: "NETWORK_REQUEST_ID_REQUIRED" });
  assert.throws(() => adapter.respond("request-1", null), { message: "NETWORK_REQUEST_RESPONSE_INVALID" });
});

test("NETWORK request adapter fails closed when the service is absent", () => {
  const adapter = createNetworkRequestAdapter(null, "consultations");
  assert.throws(() => adapter.list({}), { message: "NETWORK_SERVICE_UNAVAILABLE:consultations.list" });
  assert.throws(() => adapter.create({ title: "A", description: "B" }), { message: "NETWORK_SERVICE_UNAVAILABLE:consultations.create" });
});


test("NETWORK job adapter validates offers and delegates applications without browser identity", async () => {
  const calls = [];
  const adapter = createNetworkJobAdapter({
    list: payload => { calls.push(["list", payload]); return { items: [{ id: "job-1" }] }; },
    getById: payload => { calls.push(["get", payload]); return { id: payload.id, title: "Responsable AQ" }; },
    create: payload => { calls.push(["create", payload]); return { id: "job-2", ...payload.job }; },
    apply: payload => { calls.push(["apply", payload]); return { applicationId: "application-1" }; }
  });
  assert.equal((await adapter.list({ country: "DZ" }, { page: 1, pageSize: 10 })).items[0].id, "job-1");
  assert.deepEqual(await adapter.getById("job-1"), { id: "job-1", title: "Responsable AQ" });
  assert.equal((await adapter.create({ title: "Responsable AQ", description: "Profil qualité" })).id, "job-2");
  await adapter.apply("job-1", { message: "Motivé", cvDocumentReference: "doc-42" });
  assert.deepEqual(calls[3], ["apply", { jobId: "job-1", application: { message: "Motivé", cvDocumentReference: "doc-42" } }]);
  assert.throws(() => adapter.create({ title: "Offre sans description" }), { message: "NETWORK_JOB_REQUIRED_FIELDS" });
  assert.throws(() => adapter.getById(" "), { message: "NETWORK_JOB_ID_REQUIRED" });
  assert.throws(() => adapter.apply("job-1", null), { message: "NETWORK_JOB_APPLICATION_INVALID" });
});

test("NETWORK job adapter fails closed when recruitment service is absent", () => {
  const adapter = createNetworkJobAdapter(null);
  assert.throws(() => adapter.list({}), { message: "NETWORK_SERVICE_UNAVAILABLE:jobs.list" });
  assert.throws(() => adapter.create({ title: "Poste", description: "Description" }), { message: "NETWORK_SERVICE_UNAVAILABLE:jobs.create" });
  assert.throws(() => adapter.apply("job-1", { message: "Candidature" }), { message: "NETWORK_SERVICE_UNAVAILABLE:jobs.apply" });
});


test("NETWORK profile adapter restricts changes to CORE-managed contact fields",async()=>{const calls=[];const a=createNetworkProfileAdapter({get:()=>({firstName:"Ada"}),update:p=>{calls.push(p);return {saved:true};}});assert.equal((await a.get()).firstName,"Ada");await a.update({firstName:"Ada",lastName:"Lovelace",phone:"+33123456789",linkedinUrl:"https://www.linkedin.com/in/ada",email:"fake@x.com",company:"Fake"});assert.deepEqual(calls[0],{profile:{firstName:"Ada",lastName:"Lovelace",phone:"+33123456789",linkedinUrl:"https://www.linkedin.com/in/ada"}});assert.throws(()=>a.update({firstName:"Ada",lastName:"Lovelace",linkedinUrl:"javascript:bad"}),{message:"NETWORK_PROFILE_LINKEDIN_INVALID"});assert.throws(()=>a.update({firstName:"",lastName:"Lovelace"}),{message:"NETWORK_PROFILE_NAME_REQUIRED"});});
test("NETWORK profile avatar validates type and size",()=>{const a=createNetworkProfileAdapter({uploadAvatar:()=>true});assert.equal(a.uploadAvatar({type:"image/webp",size:1024}),true);assert.throws(()=>a.uploadAvatar({type:"image/svg+xml",size:1024}),{message:"NETWORK_PROFILE_AVATAR_TYPE_INVALID"});assert.throws(()=>a.uploadAvatar({type:"image/png",size:3000000}),{message:"NETWORK_PROFILE_AVATAR_SIZE_INVALID"});});
test("NETWORK profile adapter fails closed without CORE",()=>{const a=createNetworkProfileAdapter(null);assert.throws(()=>a.get(),{message:"NETWORK_SERVICE_UNAVAILABLE:CORE_PROFILE.get"});});
test("NETWORK messaging adapter validates and delegates private messages",async()=>{const calls=[];const a=createNetworkMessagingAdapter({listInbox:()=>({items:[{id:"m1"}]}),listSent:()=>({items:[]}),send:p=>{calls.push(p);return {id:"m2"};},markRead:p=>p});assert.equal((await a.listInbox()).items[0].id,"m1");await a.listSent({page:2,pageSize:10});await a.send({recipientEmail:"member@company.com",subject:"Bonjour",body:"Message privé"});await a.markRead("m1");assert.deepEqual(calls[0],{message:{recipientEmail:"member@company.com",subject:"Bonjour",body:"Message privé"}});assert.throws(()=>a.send({recipientEmail:"invalid",subject:"A",body:"B"}),{message:"NETWORK_MESSAGE_RECIPIENT_INVALID"});assert.throws(()=>a.send({recipientEmail:"member@company.com",subject:"",body:"B"}),{message:"NETWORK_MESSAGE_REQUIRED_FIELDS"});});
test("NETWORK messaging adapter fails closed without CORE service",()=>{const a=createNetworkMessagingAdapter(null);assert.throws(()=>a.listInbox(),{message:"NETWORK_SERVICE_UNAVAILABLE:CORE_MESSAGING.listInbox"});});

test("NETWORK dashboard distinguishes connected services without inventing totals", () => {
  assert.deepEqual(getNetworkDashboardServiceState({ items: [{ id: "x" }] }), {
    connected: true, total: null
  });
  assert.deepEqual(getNetworkDashboardServiceState({ items: [], total: 0 }), {
    connected: true, total: 0
  });
  assert.deepEqual(getNetworkDashboardServiceState({ items: [], totalCount: "12" }), {
    connected: true, total: 12
  });
  assert.deepEqual(getNetworkDashboardServiceState(null), {
    connected: false, total: null
  });
  assert.deepEqual(getNetworkDashboardServiceState({ records: [] }), {
    connected: false, total: null
  });
});

test("NETWORK centre de pilotage résume uniquement les enregistrements reçus", () => {
  assert.deepEqual(summarizeNetworkOpportunityRecords([
    { status: "published" }, { status: "open" }, { status: "completed" }, { status: "" }, {}
  ]), { total: 5, open: 2, closed: 1, unknown: 2 });
  assert.deepEqual(summarizeNetworkOpportunityRecords(null), { total: 0, open: 0, closed: 0, unknown: 0 });
});
