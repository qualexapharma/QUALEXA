import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresPeopleRepository } from "../../src/server/core/people/postgres-people-repository.js";

function fixture({ actor = { userId: "u1", companyId: "c1" }, failNotification = false } = {}) {
  const queries = [];
  const client = {
    async query(sql, params = []) {
      queries.push({ sql, params });
      if (sql === "BEGIN" || sql === "COMMIT" || sql === "ROLLBACK") return { rows: [] };
      if (sql.includes("INSERT INTO core_private_messages")) return { rows: [{ id: "m1", subject: params[4] }] };
      return { rows: [] };
    },
    release() {}
  };
  const pool = {
    async query(sql, params = []) { queries.push({ sql, params }); return { rows: [] }; },
    async connect() { return client; }
  };
  const repository = createPostgresPeopleRepository({
    pool,
    getAuthenticatedActor: async () => actor,
    resolveUserByEmail: async () => ({ userId: "u2", companyId: "c2" }),
    notificationWriter: {
      async createMessageReceived() { if (failNotification) throw new Error("notification failed"); },
      async listForUser() { return []; },
      async markReadForUser() { return { ok: true }; }
    },
    avatarStorage: {
      async putPrivateImage() { return { key: "private/u1/avatar.webp" }; },
      async createReadUrl() { return "https://private.invalid/signed"; },
      async deletePrivate() {}
    }
  });
  return { repository, queries };
}

test("repository refuses missing trusted server dependencies", () => {
  assert.throws(() => createPostgresPeopleRepository({}), /CORE_PEOPLE_PG_POOL_REQUIRED/);
});

test("repository rejects a forged user identity before querying", async () => {
  const f = fixture();
  await assert.rejects(f.repository.getProfile({ userId: "attacker", companyId: "c1" }), /CORE_SERVER_ACTOR_MISMATCH/);
  assert.equal(f.queries.length, 0);
});

test("message creation and central notification share one transaction", async () => {
  const f = fixture();
  const result = await f.repository.sendMessage({
    senderId: "u1", senderCompanyId: "c1", recipientEmail: "person@example.test", subject: "Hello", body: "Private"
  });
  assert.equal(result.id, "m1");
  assert.deepEqual(f.queries.filter(x => ["BEGIN", "COMMIT", "ROLLBACK"].includes(x.sql)).map(x => x.sql), ["BEGIN", "COMMIT"]);
});

test("notification failure rolls message transaction back", async () => {
  const f = fixture({ failNotification: true });
  await assert.rejects(f.repository.sendMessage({
    senderId: "u1", senderCompanyId: "c1", recipientEmail: "person@example.test", subject: "Hello", body: "Private"
  }), /notification failed/);
  assert.deepEqual(f.queries.filter(x => ["BEGIN", "COMMIT", "ROLLBACK"].includes(x.sql)).map(x => x.sql), ["BEGIN", "ROLLBACK"]);
});

test("message read update is restricted to the authenticated recipient", async () => {
  const f = fixture();
  await assert.rejects(f.repository.markMessageRead({ userId: "u1", companyId: "c1", messageId: "m1" }), /CORE_MESSAGE_NOT_FOUND_OR_FORBIDDEN/);
  const query = f.queries.find(x => x.sql.includes("UPDATE core_private_messages"));
  assert.deepEqual(query.params, ["m1", "u1", "c1"]);
});
