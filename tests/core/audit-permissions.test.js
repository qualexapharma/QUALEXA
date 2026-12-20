import test from "node:test";
import assert from "node:assert/strict";
import { createAuditEvent } from "../../src/core/audit-trail/audit-event.js";
import { hasPermission } from "../../src/core/permissions/permission-check.js";

test("audit event validates and normalizes timestamp", () => {
  const event = createAuditEvent({ id:"1", type:"USER_UPDATED", actorId:"u1", occurredAt:"2026-12-20T10:00:00Z", entityType:"user", entityId:"u2", metadata:{changed:["role"]} });
  assert.equal(event.occurredAt, "2026-12-20T10:00:00.000Z");
  assert.equal(Object.isFrozen(event), true);
  assert.throws(() => createAuditEvent({ id:"1" }), /Champ obligatoire/);
});

test("permission check supports direct and company-scoped grants", () => {
  assert.equal(hasPermission({active:true,permissions:["users.read"]},"users.read"), true);
  assert.equal(hasPermission({active:true,scopedPermissions:{"company:c1":["equipment.write"]}},"equipment.write",{companyId:"c1"}), true);
  assert.equal(hasPermission({active:false,permissions:["*"]},"anything"), false);
});
