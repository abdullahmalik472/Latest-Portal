// Bulk "load" data for performance practice (EXPLAIN, indexes). Never run against production.
//
//   npm run db:seed:load              add 50 orgs, 200k users, 50k courses
//   npm run db:seed:load -- --users=500000 --courses=100000
//   npm run db:seed:load -- --clean   delete everything this script created
//
// Every row is recognisable so --clean removes exactly these: org names start with "Load Org ",
// emails end with "@load.test". Passwords are an unusable hash: nobody can log in as a load user.
import { randomUUID } from "node:crypto";
import { env } from "../../src/config/env.js";
import { pool } from "../../src/db/pool.js";

if (env.isProd) {
  console.error("Refusing to load bulk data with NODE_ENV=production.");
  process.exit(1);
}

const arg = (name, def) => {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? Number(hit.split("=")[1]) : def;
};
const ORGS = arg("orgs", 50);
const USERS = arg("users", 200_000);
const COURSES = arg("courses", 50_000);
const BATCH = 5_000;
const ORG_PREFIX = "Load Org ";
const EMAIL_DOMAIN = "@load.test";
const NO_LOGIN_HASH = "!load-user-cannot-log-in"; // not a bcrypt hash, so bcrypt.compare always fails

const DAY = 86_400_000;
const randomPastDate = (days) => new Date(Date.now() - Math.floor(Math.random() * days * DAY));
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
// Skewed so a few orgs are big and many are small, like real tenants.
const pickSkewed = (arr) => arr[Math.floor(arr.length * Math.random() ** 2)];
const roleFor = (r) => (r < 0.01 ? "admin" : r < 0.1 ? "teacher" : "student");

async function insertBatches(label, total, makeRow, sql) {
  for (let done = 0; done < total; done += BATCH) {
    const rows = [];
    for (let i = done; i < Math.min(done + BATCH, total); i++) rows.push(makeRow(i));
    // pool.query (not execute) expands a nested array into a multi-row VALUES list.
    await pool.query(sql, [rows]);
    process.stdout.write(`\r  ${label}: ${Math.min(done + BATCH, total).toLocaleString()} / ${total.toLocaleString()}`);
  }
  process.stdout.write("\n");
}

async function clean() {
  const [c] = await pool.query(
    `DELETE c FROM courses c JOIN orgs o ON o.id = c.org_id WHERE o.name LIKE CONCAT(?, '%')`, [ORG_PREFIX]);
  const [s] = await pool.query(
    `DELETE s FROM sessions s JOIN users u ON u.id = s.user_id WHERE u.email LIKE CONCAT('%', ?)`, [EMAIL_DOMAIN]);
  const [u] = await pool.query(`DELETE FROM users WHERE email LIKE CONCAT('%', ?)`, [EMAIL_DOMAIN]);
  const [o] = await pool.query(`DELETE FROM orgs WHERE name LIKE CONCAT(?, '%')`, [ORG_PREFIX]);
  console.log(`Removed ${o.affectedRows} orgs, ${u.affectedRows} users, ${c.affectedRows} courses, ${s.affectedRows} sessions.`);
}

async function load() {
  const [[{ n }]] = await pool.query(`SELECT COUNT(*) AS n FROM orgs WHERE name LIKE CONCAT(?, '%')`, [ORG_PREFIX]);
  if (Number(n) > 0) throw new Error("Load data already exists. Run with --clean first.");

  const runTag = Date.now().toString(36); // keeps reg numbers unique across load runs
  const orgs = Array.from({ length: ORGS }, (_, i) => [randomUUID(), `${ORG_PREFIX}${String(i + 1).padStart(3, "0")}`, randomPastDate(730)]);
  await pool.query("INSERT INTO orgs (id, name, created_at) VALUES ?", [orgs]);
  console.log(`  orgs: ${ORGS}`);

  const teachersByOrg = new Map(orgs.map(([id]) => [id, []]));
  await insertBatches("users", USERS, (i) => {
    const id = randomUUID();
    const orgId = pickSkewed(orgs)[0];
    const role = roleFor(Math.random());
    if (role === "teacher") teachersByOrg.get(orgId).push(id);
    return [id, orgId, `Load User ${i}`, `user${i}${EMAIL_DOMAIN}`, NO_LOGIN_HASH, role, `L-${runTag}-${i}`, randomPastDate(365)];
  }, "INSERT INTO users (id, org_id, name, email, password_hash, role, reg, created_at) VALUES ?");

  const teachers = [...teachersByOrg.entries()].flatMap(([orgId, ids]) => ids.map((id) => [orgId, id]));
  if (!teachers.length) throw new Error("No teachers were generated; increase --users.");
  await insertBatches("courses", COURSES, (i) => {
    const [orgId, teacherId] = pick(teachers);
    return [randomUUID(), orgId, teacherId, `Load Course ${i}`, randomPastDate(365)];
  }, "INSERT INTO courses (id, org_id, teacher_id, title, created_at) VALUES ?");

  // Refresh index statistics so EXPLAIN's row estimates reflect the new data.
  await pool.query("ANALYZE TABLE orgs, users, courses");
  console.log("Done. Index statistics refreshed (ANALYZE TABLE).");
}

const started = Date.now();
try {
  await (process.argv.includes("--clean") ? clean() : load());
  console.log(`Took ${((Date.now() - started) / 1000).toFixed(1)}s`);
} catch (err) {
  console.error("Load seed failed:", err.message);
  process.exitCode = 1;
} finally {
  await pool.end();
}
