// Unit tests for the authorization table: npm test (node:test, no database needed).
import assert from "node:assert/strict";
import { test } from "node:test";
import { ACTIONS, authorize, can } from "../src/auth/policy.js";

const admin = { id: "a1", role: "admin", orgId: null };
const teacher = { id: "t1", role: "teacher", orgId: "org1" };
const student = { id: "s1", role: "student", orgId: "org1" };

test("admin-only actions", () => {
  for (const action of ACTIONS.filter((a) => a !== "course:create")) {
    assert.equal(can(admin, action), true, action);
    assert.equal(can(teacher, action), false, action);
    assert.equal(can(student, action), false, action);
  }
});

test("course:create, route level (no resource): admin and teacher pass, student does not", () => {
  assert.equal(can(admin, "course:create"), true);
  assert.equal(can(teacher, "course:create"), true);
  assert.equal(can(student, "course:create"), false);
});

test("course:create, service level: a teacher only for themselves in their own org", () => {
  assert.equal(can(teacher, "course:create", { orgId: "org1", teacherId: "t1" }), true);
  assert.equal(can(teacher, "course:create", { orgId: "org2", teacherId: "t1" }), false, "other org");
  assert.equal(can(teacher, "course:create", { orgId: "org1", teacherId: "t2" }), false, "other teacher");
  assert.equal(can({ ...teacher, orgId: null }, "course:create", { orgId: null, teacherId: "t1" }), false, "no org");
  assert.equal(can(admin, "course:create", { orgId: "org2", teacherId: "t9" }), true);
});

test("fails closed", () => {
  assert.equal(can(admin, "user:delete"), false, "unknown action");
  assert.equal(can(undefined, "user:list"), false, "no user");
  assert.equal(can({ id: "x", role: "superuser" }, "user:list"), false, "unknown role");
  assert.equal(can({ id: "x", role: "toString" }, "user:list"), false, "prototype key as role");
  assert.throws(() => authorize(student, "course:create"), { status: 403, code: "FORBIDDEN" });
});
