/**
 * Tests du moteur de cartographie et de l'adaptateur de l'espace de relations.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeRelationSpaceProfiles, buildRelationSpaceLayout, createNetworkRelationSpaceAdapter, createRelationSpaceDemoGraph } from "./network-relation-space.js";

test("l'espace de relations normalise les profils professionnels existants", () => {
  assert.deepEqual(normalizeRelationSpaceProfiles([{ id: "p1", fullName: "A. Expert", title: "Pharmacien" }], "owner"), [
    { id: "p1", name: "A. Expert", role: "Pharmacien", organization: "" }
  ]);
});

test("l'espace de relations refuse auto-sélection, doublons et réponses invalides", () => {
  assert.throws(() => normalizeRelationSpaceProfiles([{ id: "owner" }], "owner"), { message: "NETWORK_RELATION_SPACE_PROFILE_INVALID" });
  assert.throws(() => normalizeRelationSpaceProfiles([{ id: "p1" }, { id: "p1" }], "owner"), { message: "NETWORK_RELATION_SPACE_DUPLICATE" });
  assert.throws(() => normalizeRelationSpaceProfiles(null, "owner"), { message: "NETWORK_RELATION_SPACE_INVALID_RESPONSE" });
  assert.throws(() => normalizeRelationSpaceProfiles([{ id: "p1" }], ""), { message: "NETWORK_RELATION_SPACE_OWNER_REQUIRED" });
  assert.throws(() => normalizeRelationSpaceProfiles(Array.from({ length: 11 }, (_, index) => ({ id: String(index) })), "owner"), { message: "NETWORK_RELATION_SPACE_LIMIT_REACHED" });
});

test("la disposition radiale est stable et respecte le plafond de dix nœuds", () => {
  const profiles = Array.from({ length: 12 }, (_, index) => ({ id: String(index) }));
  const first = buildRelationSpaceLayout(profiles);
  assert.equal(first.length, 10);
  assert.deepEqual(first, buildRelationSpaceLayout(profiles));
  assert.equal(first[0].x, 500);
  assert.equal(first[0].y, 130);
});

test("l'adaptateur transmet uniquement l'identifiant du profil cible", async () => {
  const calls = [];
  const adapter = createNetworkRelationSpaceAdapter({
    list: async () => ({ ownerProfileId: "owner", items: [{ id: "target", name: "Expert" }] }),
    add: async payload => { calls.push(["add", payload]); return true; },
    remove: async payload => { calls.push(["remove", payload]); return true; }
  });
  assert.equal((await adapter.list())[0].id, "target");
  await adapter.add("target");
  await adapter.remove("target");
  assert.deepEqual(calls, [["add", { profileId: "target" }], ["remove", { profileId: "target" }]]);
  assert.throws(() => adapter.add(" "), { message: "NETWORK_RELATION_SPACE_PROFILE_ID_REQUIRED" });
});

test("l'adaptateur échoue fermé si le service persistant est absent", async () => {
  await assert.rejects(createNetworkRelationSpaceAdapter(null).list(), { message: "NETWORK_SERVICE_UNAVAILABLE:relationSpace.list" });
});


test("la simulation génère exactement 1 000 profils et un réseau de liens aléatoires reproductible", () => {
  const graph = createRelationSpaceDemoGraph(1000, 42);
  assert.equal(graph.nodes.length, 1000);
  assert.ok(graph.links.length >= 1000);
  assert.equal(graph.isDemo, true);
  assert.ok(graph.nodes.every(node => Number.isFinite(node.x) && Number.isFinite(node.y) && Number.isFinite(node.z)));
  assert.ok(graph.nodes.some(node => node.z < 0) && graph.nodes.some(node => node.z > 0));
  assert.deepEqual(graph, createRelationSpaceDemoGraph(1000, 42));
  assert.ok(graph.links.every(link => link.source !== link.target && link.source >= 0 && link.target < 1000));
});

test("la simulation ne dépasse jamais 1 000 profils", () => {
  assert.equal(createRelationSpaceDemoGraph(1500).nodes.length, 1000);
  assert.equal(createRelationSpaceDemoGraph(1).nodes.length, 1);
});
