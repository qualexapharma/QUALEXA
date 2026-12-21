import test from "node:test";
import assert from "node:assert/strict";
import { createCorePeopleHttpHandler } from "../../src/server/core/people/http-handler.js";

function fixture({ authenticated = true, csrf = true } = {}) {
  const calls = [];
  const repository = Object.fromEntries([
    "getProfile","updateProfile","uploadAvatar","listMessages","sendMessage",
    "markMessageRead","listNotifications","markNotificationRead"
  ].map(name => [name, async args => { calls.push({ name, args }); return { ok: true }; }]));
  const handler = createCorePeopleHttpHandler({
    repository,
    getContext: async () => authenticated ? { user: { id: "u1" }, company: { id: "c1" } } : null,
    verifyCsrf: async () => csrf
  });
  return { handler, calls };
}

test("HTTP handler requires an authenticated CORE session", async () => {
  const { handler } = fixture({ authenticated: false });
  const response = await handler(new Request("https://qualexa.test/api/core/people/profile"));
  assert.equal(response.status, 401);
});

test("HTTP handler rejects mutating requests without CSRF validation", async () => {
  const { handler, calls } = fixture({ csrf: false });
  const response = await handler(new Request("https://qualexa.test/api/core/people/messages", {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({ recipientEmail: "x@example.test", subject: "Hi", body: "Hello" })
  }));
  assert.equal(response.status, 403);
  assert.equal(calls.length, 0);
});

test("HTTP handler routes inbox to the authenticated repository scope", async () => {
  const { handler, calls } = fixture();
  const response = await handler(new Request("https://qualexa.test/api/core/people/messages/inbox?page=2&pageSize=5"));
  assert.equal(response.status, 200);
  assert.equal(calls[0].name, "listMessages");
  assert.equal(calls[0].args.userId, "u1");
  assert.equal(calls[0].args.companyId, "c1");
  assert.equal(calls[0].args.folder, "inbox");
});

test("HTTP handler does not expose unknown routes", async () => {
  const { handler } = fixture();
  const response = await handler(new Request("https://qualexa.test/api/core/people/private-admin"));
  assert.equal(response.status, 404);
});
