// Proves the RLS policies, trigger and stats function (migrations 006-009) against the live database.
//
//   npm run db:rls-check
//
// Each check runs as a real seeded user inside a transaction that is ALWAYS rolled back,
// so nothing is changed. Needs the demo seed (npm run db:seed) for a student, a teacher and an admin.
import { randomUUID } from "node:crypto";
import { closePool, withClaims } from "../src/db/pg.ts";
import { must, sb } from "../src/db/supabase.ts";

const failures = [];
const check = (name, ok, detail = "") => {
  console.log(`  ${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  -> ${detail}`}`);
  if (!ok) failures.push(name);
};

const claimsOf = (u) => ({ sub: u.id, org_id: u.org_id, app_role: u.role });
/** Run fn as `who` (claims object) and roll back. */
const as = (who, fn) => withClaims(who, fn, { commit: false });
/** Run fn as `who`; resolve to the SQLSTATE it failed with, or "ok". */
const errorCode = (who, fn) => as(who, fn).then(() => "ok", (err) => err.code ?? err.message);
const count = async (db, sql, params) => Number((await db.query(sql, params)).rows[0].n);

// Pick real users with the service role (bypasses RLS, used only to set up the test).
const all = must(await sb.from("users").select("id, org_id, role, name").order("created_at"));
const student = all.find((u) => u.role === "student");
const teacher = all.find((u) => u.role === "teacher" && u.org_id === student?.org_id);
const otherTeacher = all.find((u) => u.role === "teacher" && u.org_id !== student?.org_id);
const admin = all.find((u) => u.role === "admin");
if (!student || !teacher || !otherTeacher || !admin) {
  console.error("Need a student, a teacher in the same org, a teacher in another org, and an admin. Run npm run db:seed.");
  process.exit(1);
}
const totals = {
  users: all.length,
  courses: must(await sb.from("courses").select("id, org_id, teacher_id")),
};
const studentOrgTeachers = all.filter((u) => u.role === "teacher" && u.org_id === student.org_id).length;
const studentOrgCourses = totals.courses.filter((c) => c.org_id === student.org_id).length;

try {
  console.log("\nNo identity (role authenticated, no claims)");
  await as({}, async (db) => {
    check("sees no users", (await count(db, "select count(*) as n from public.users")) === 0);
    check("sees no courses", (await count(db, "select count(*) as n from public.courses")) === 0);
    check("sees no orgs", (await count(db, "select count(*) as n from public.orgs")) === 0);
  });
  check("dashboard_stats() refuses", (await errorCode({}, (db) => db.query("select * from public.dashboard_stats()"))) === "42501");

  console.log(`\nStudent (${student.name})`);
  const S = claimsOf(student);
  await as(S, async (db) => {
    const users = await count(db, "select count(*) as n from public.users");
    check("sees only self + own org's teachers", users === 1 + studentOrgTeachers, `saw ${users}`);
    const others = await count(db, "select count(*) as n from public.users where org_id <> $1", [student.org_id]);
    check("sees nobody from other orgs", others === 0, `saw ${others}`);
    const courses = await count(db, "select count(*) as n from public.courses");
    check("sees only own org's courses", courses === studentOrgCourses, `saw ${courses}, expected ${studentOrgCourses}`);
    const stats = (await db.query("select * from public.dashboard_stats()")).rows[0];
    check("dashboard_stats() counts own org (aggregates only)", Number(stats.courses) === studentOrgCourses, JSON.stringify(stats));
  });
  check("cannot read password_hash (column not granted)",
    (await errorCode(S, (db) => db.query("select password_hash from public.users"))) === "42501");
  check("cannot change own role (column not granted)",
    (await errorCode(S, (db) => db.query("update public.users set role = 'admin' where id = $1", [student.id]))) === "42501");
  await as(S, async (db) => {
    const r = await db.query("update public.users set name = 'x' where id = $1", [teacher.id]);
    check("cannot rename someone else (0 rows updated)", r.rowCount === 0, `updated ${r.rowCount}`);
  });
  check("cannot create a course", (await errorCode(S, (db) => db.query(
    "insert into public.courses (id, org_id, teacher_id, title, created_at) values ($1, $2, $3, 'Hack', now())",
    [randomUUID(), student.org_id, teacher.id]))) === "42501");

  console.log(`\nTeacher (${teacher.name})`);
  const T = claimsOf(teacher);
  const insertCourse = (orgId, teacherId) => (db) => db.query(
    "insert into public.courses (id, org_id, teacher_id, title, created_at) values ($1, $2, $3, 'RLS test', now())",
    [randomUUID(), orgId, teacherId]);
  check("can create own course in own org", (await errorCode(T, insertCourse(teacher.org_id, teacher.id))) === "ok");
  check("cannot create a course as another teacher", (await errorCode(T, insertCourse(otherTeacher.org_id, otherTeacher.id))) === "42501");
  // BEFORE triggers fire before the RLS WITH CHECK test, so the trigger (OP001) rejects this one first.
  const crossOrg = await errorCode(T, insertCourse(otherTeacher.org_id, teacher.id));
  check("cannot create a course in another org (trigger fires before RLS)", crossOrg === "OP001", crossOrg);
  const foreignCourse = totals.courses.find((c) => c.teacher_id !== teacher.id);
  if (foreignCourse) {
    await as(T, async (db) => {
      const r = await db.query("delete from public.courses where id = $1", [foreignCourse.id]);
      check("cannot delete another teacher's course (0 rows)", r.rowCount === 0, `deleted ${r.rowCount}`);
    });
  }

  console.log(`\nAdmin (${admin.name})`);
  const A = claimsOf(admin);
  await as(A, async (db) => {
    const users = await count(db, "select count(*) as n from public.users");
    check("sees every user", users === totals.users, `saw ${users} of ${totals.users}`);
  });
  check("trigger: cannot assign a teacher from another org",
    (await errorCode(A, insertCourse(student.org_id, otherTeacher.id))) === "OP001");
  check("trigger: cannot assign a student as teacher",
    (await errorCode(A, insertCourse(student.org_id, student.id))) === "OP001");
  check("can create a valid course for any org", (await errorCode(A, insertCourse(otherTeacher.org_id, otherTeacher.id))) === "ok");
} finally {
  await closePool();
}

console.log(failures.length ? `\n${failures.length} check(s) FAILED` : "\nAll RLS checks passed (every change was rolled back).");
process.exitCode = failures.length ? 1 : 0;
