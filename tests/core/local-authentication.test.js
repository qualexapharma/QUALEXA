import test from "node:test";
import assert from "node:assert/strict";
import { authenticateLocalUser } from "../../src/core/authentication/local-authentication.js";

const user = (overrides = {}) => ({
  id: "u1", username: "alice", password: "secret", active: true,
  login_failed_attempts: 0, login_locked_until: null, ...overrides
});

test("local authentication accepts valid credentials and resets failure counters", () => {
  const account = user({ login_failed_attempts: 3, login_locked_until: null });
  const result = authenticateLocalUser({
    users: [account], username: " ALICE ", password: "secret",
    now: new Date("2026-12-20T08:00:00Z")
  });
  assert.equal(result.ok, true);
  assert.equal(result.user, account);
  assert.equal(account.login_failed_attempts, 0);
  assert.equal(account.login_locked_until, null);
});

test("local authentication rejects an unknown username without mutating users", () => {
  const account = user();
  const result = authenticateLocalUser({ users: [account], username: "unknown", password: "secret" });
  assert.equal(result.ok, false);
  assert.equal(result.reason, "unknown_user");
  assert.equal(result.status, 401);
  assert.equal(account.login_failed_attempts, 0);
});

test("local authentication rejects inactive and currently locked accounts", () => {
  const inactive = user({ active: false });
  const locked = user({ login_locked_until: "2026-12-20T08:15:00.000Z" });
  const now = new Date("2026-12-20T08:00:00.000Z");
  assert.equal(authenticateLocalUser({ users: [inactive], username: "alice", password: "secret", now }).reason, "inactive_user");
  const result = authenticateLocalUser({ users: [locked], username: "alice", password: "secret", now });
  assert.equal(result.reason, "locked_user");
  assert.equal(result.status, 423);
});

test("fifth invalid password locks the account for fifteen minutes", () => {
  const account = user({ login_failed_attempts: 4 });
  const now = new Date("2026-12-20T08:00:00.000Z");
  const result = authenticateLocalUser({ users: [account], username: "alice", password: "wrong", now });
  assert.equal(result.reason, "invalid_password");
  assert.equal(result.failedAttempts, 5);
  assert.equal(result.lockedUntil, "2026-12-20T08:15:00.000Z");
  assert.equal(result.status, 401);
});

test("expired lockout is reset before a successful login", () => {
  const account = user({ login_failed_attempts: 5, login_locked_until: "2026-12-20T07:59:00.000Z" });
  const result = authenticateLocalUser({
    users: [account], username: "alice", password: "secret",
    now: new Date("2026-12-20T08:00:00.000Z")
  });
  assert.equal(result.ok, true);
  assert.equal(account.login_failed_attempts, 0);
  assert.equal(account.login_locked_until, null);
});

test("local authentication rejects missing user collections", () => {
  assert.throws(() => authenticateLocalUser({ users: null, username: "alice", password: "secret" }), /liste des utilisateurs/);
});
