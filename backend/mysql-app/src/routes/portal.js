import { Router } from "express";
import { requirePermission } from "../auth/policy.js";
import { authenticate } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import * as portal from "../services/portal.js";
import { registrationReport } from "../services/reports.ts";
import { createCourseSchema, createOrgSchema, createUserSchema, listCoursesQuery, listUsersQuery, reportQuery } from "../validation/schemas.ts";

const router = Router();

// Public: organization names for the sign-up form.
router.get("/orgs", async (_req, res) => res.json({ orgs: await portal.listOrgs() }));

// Everything below requires a valid session.
router.use(authenticate);

router.get("/stats", async (req, res) => res.json({ stats: await portal.getStats(req.auth.user) }));

router.get("/courses", validate(listCoursesQuery, "query"), async (req, res) => {
  const { mine, limit, after } = req.valid.query;
  res.json(await portal.listCourses(req.auth.user, { mine: Boolean(mine), limit, after })); // { courses, nextCursor }
});

router.post("/courses", requirePermission("course:create"), validate(createCourseSchema), async (req, res) => {
  res.status(201).json({ course: await portal.createCourse(req.auth.user, req.valid.body) });
});

router.post("/orgs", requirePermission("org:create"), validate(createOrgSchema), async (req, res) => {
  res.status(201).json({ org: await portal.createOrg(req.valid.body) });
});

router.get("/orgs/details", requirePermission("org:viewDetails"), async (_req, res) => res.json({ orgs: await portal.orgDetails() }));

router.get("/users", requirePermission("user:list"), validate(listUsersQuery, "query"), async (req, res) => {
  res.json({ users: await portal.listUsers(req.valid.query) });
});

router.post("/users", requirePermission("user:create"), validate(createUserSchema), async (req, res) => {
  res.status(201).json({ user: await portal.createUser(req.valid.body) });
});

router.get("/reports/registrations", requirePermission("report:view"), validate(reportQuery, "query"), async (req, res) => {
  res.json(await registrationReport(req.valid.query));
});

export default router;
