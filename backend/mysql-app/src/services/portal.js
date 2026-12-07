import { randomUUID } from "node:crypto";
import * as courses from "../repositories/courses.ts";
import * as orgs from "../repositories/orgs.js";
import * as stats from "../repositories/stats.js";
import * as users from "../repositories/users.ts";
import { authorize, can } from "../auth/policy.js";
import { badRequest } from "../utils/errors.js";
import { createAccount } from "./auth.ts";

export const listOrgs = () => orgs.list();
export const orgDetails = () => orgs.details();
export const createOrg = ({ name }) => orgs.insert({ id: randomUUID(), name, createdAt: new Date() });

/** Admins see global numbers; everyone else sees their own organization. */
export const getStats = (user) => stats.counts(can(user, "stats:viewAll") ? null : user.orgId);

/** One page of courses ({ courses, nextCursor }). Pass nextCursor back as `after` to get the next page. */
export function listCourses(user, { mine, limit, after } = {}) {
  const cursor = after ? courses.decodeCursor(after) : null;
  if (after && !cursor) throw badRequest("INVALID_CURSOR", "This page link is no longer valid, reload the list");
  const page = { limit, after: cursor };
  if (can(user, "course:viewAll")) return courses.list(page);
  if (mine && user.role === "teacher") return courses.list({ ...page, teacherId: user.id });
  return courses.list({ ...page, orgId: user.orgId });
}

/**
 * Teachers create courses for themselves in their own org: the form doesn't send orgId/teacherId for them,
 * so fill those in, then let the policy check the finished resource (it rejects anything else).
 */
export async function createCourse(user, { title, orgId, teacherId }) {
  if (user.role === "teacher") {
    orgId = user.orgId;
    teacherId = user.id;
  } else if (!orgId || !teacherId) {
    throw badRequest("VALIDATION_ERROR", "Choose an organization and a teacher");
  }
  authorize(user, "course:create", { orgId, teacherId });
  // Data integrity, not permission: the chosen teacher must actually teach in the chosen org.
  if (!(await users.isTeacherInOrg(teacherId, orgId))) {
    throw badRequest("TEACHER_NOT_IN_ORG", "Pick a teacher from this organization (add one first if none exist)");
  }
  return courses.insert({ id: randomUUID(), orgId, teacherId, title, createdAt: new Date() });
}

export const listUsers = (filters) => users.list(filters);
export const createUser = (input) => createAccount(input);
