import { randomUUID } from "node:crypto";
import { asUser } from "../db/pg.ts";
import * as courses from "../repositories/courses.ts";
import * as orgs from "../repositories/orgs.js";
import * as stats from "../repositories/stats.js";
import * as users from "../repositories/users.ts";
import { authorize, can } from "../auth/policy.js";
import { badRequest } from "../utils/errors.js";
import { createAccount } from "./auth.ts";

// Every function that takes `user` runs its queries through asUser(): the database enforces the RLS
// policies (migration 007) on top of the checks here. The checks stay because they give clear errors
// and decide *which* of the visible rows a screen wants; RLS is the safety net if one is ever wrong.

/** Public (sign-up form, no user yet): service role. */
export const listOrgs = () => orgs.list();

export const orgDetails = (user) => asUser(user, (db) => orgs.details(db));

export const createOrg = (user, { name }) => asUser(user, (db) => orgs.insert(db, { id: randomUUID(), name, createdAt: new Date() }));

/** Admins see global numbers; everyone else sees their own organization (decided inside dashboard_stats()). */
export const getStats = (user) => asUser(user, (db) => stats.counts(db));

export function listCourses(user, { mine } = {}) {
  let filter = {};
  if (!can(user, "course:viewAll")) filter = mine && user.role === "teacher" ? { teacherId: user.id } : { orgId: user.orgId };
  return asUser(user, (db) => courses.list(db, filter));
}

/**
 * Teachers create courses for themselves in their own org: the form doesn't send orgId/teacherId for them,
 * so fill those in, then let the policy check the finished resource (it rejects anything else).
 */
export function createCourse(user, { title, orgId, teacherId }) {
  if (user.role === "teacher") {
    orgId = user.orgId;
    teacherId = user.id;
  } else if (!orgId || !teacherId) {
    throw badRequest("VALIDATION_ERROR", "Choose an organization and a teacher");
  }
  authorize(user, "course:create", { orgId, teacherId });
  // "Is this teacher in this org?" is enforced by the courses_teacher_in_org trigger (migration 008).
  return asUser(user, (db) => courses.insert(db, { id: randomUUID(), orgId, teacherId, title, createdAt: new Date() }));
}

export const listUsers = (user, filters) => asUser(user, (db) => users.listVisible(db, filters));

/** Creating accounts hashes passwords and checks the email rules: stays in the auth service (service role). */
export const createUser = (input) => createAccount(input);
