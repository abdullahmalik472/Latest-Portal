import { forbidden } from "../utils/errors.js";

/**
 * Every authorization decision in the API, in one table.
 *
 * RBAC: the role grants the permission ("teachers may create courses").
 * ABAC: an optional condition on the user's and the resource's attributes narrows it ("…in their own org,
 * as themselves"). A role listed with `true` has the permission unconditionally.
 *
 * Two kinds of check use the same table:
 *  - Route level, no resource yet: can(user, "course:create") asks "could this user ever do this?". A
 *    conditional grant answers yes here, so the request reaches the service.
 *  - Service level, with the resource: can(user, "course:create", { orgId, teacherId }) evaluates the condition.
 *
 * Adding a role or a permission means editing this table, not hunting for `role === "admin"` in handlers.
 * Unknown actions are denied (default deny), so a typo fails closed.
 *
 * @typedef {{ id: string, role: string, orgId?: string | null }} Actor
 * @typedef {(user: Actor, resource: any) => boolean} Condition
 */

/** Course belongs to the teacher's own org and is taught by them. */
const ownCourse = (user, course) => Boolean(user.orgId) && course.orgId === user.orgId && course.teacherId === user.id;

/** @type {Record<string, Record<string, true | Condition>>} */
const POLICIES = {
  "org:create": { admin: true },
  "org:viewDetails": { admin: true },
  "user:list": { admin: true },
  "user:create": { admin: true },
  "report:view": { admin: true },
  "migration:view": { admin: true },
  // Read scope: without these the user only sees their own org (the services narrow the query).
  "stats:viewAll": { admin: true },
  "course:viewAll": { admin: true },
  "course:create": { admin: true, teacher: ownCourse },
};

/**
 * @param {Actor | undefined} user
 * @param {string} action
 * @param {object} [resource] leave out for the route-level "could they ever" check
 */
export function can(user, action, resource) {
  const rules = Object.hasOwn(POLICIES, action) ? POLICIES[action] : undefined;
  // hasOwn, not rules[user.role]: a role named "toString" must not find Object.prototype.toString.
  const grant = user && rules && Object.hasOwn(rules, user.role) ? rules[user.role] : undefined;
  if (!grant) return false;
  if (grant === true || resource === undefined) return true;
  return grant(user, resource);
}

/** Service-level check: throws 403 when the user may not perform `action` (on `resource`). */
export function authorize(user, action, resource) {
  if (!can(user, action, resource)) throw forbidden();
}

/** Route-level check, after authenticate. */
export const requirePermission = (action) => (req, _res, next) => {
  authorize(req.auth?.user, action);
  next();
};

/** For tests and docs: the actions this table knows about. */
export const ACTIONS = Object.freeze(Object.keys(POLICIES));
