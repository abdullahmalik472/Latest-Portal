import { pool } from "../db/pool.js";
import { conflict } from "../utils/errors.js";
import { toPublicUser } from "./mappers.ts";

export async function list() {
  const [rows] = await pool.execute("SELECT id, name FROM orgs ORDER BY name");
  return rows;
}

export async function findById(id) {
  const [rows] = await pool.execute("SELECT id, name FROM orgs WHERE id = ?", [id]);
  return rows[0] ?? null;
}

export async function findByIds(ids) {
  if (!ids.length) return [];
  const [rows] = await pool.query("SELECT id, name FROM orgs WHERE id IN (?) ORDER BY name", [ids]);
  return rows;
}

export async function insert({ id, name, createdAt }) {
  try {
    await pool.execute("INSERT INTO orgs (id, name, created_at) VALUES (?, ?, ?)", [id, name, createdAt]);
  } catch (err) {
    if (err.code === "ER_DUP_ENTRY") throw conflict("ORG_EXISTS", "This organization already exists");
    throw err;
  }
  return { id, name };
}

/** How many of the newest members each org card shows. The full list is the paginated /users?orgId=. */
export const MEMBERS_PREVIEW = 20;

/**
 * Every org with its counts and newest members (admin overview). Three queries, whatever the org count:
 *
 *  1. orgs + course count: correlated COUNT per org, answered from ix_courses_org_created (measured faster
 *     than LEFT JOIN + GROUP BY, which builds a temporary table and sorts it).
 *  2. member counts: GROUP BY org_id, role, a covering scan of ix_users_org_role_created (no table rows read).
 *  3. newest members: one UNION ALL of "(... WHERE org_id = ? ORDER BY created_at DESC LIMIT 20)", one branch
 *     per org. Each branch reads ix_users_org_created backwards and stops after 20 rows. One round trip, so
 *     no N+1. (A LATERAL join reads the same rows, but MySQL 8.0 sorts each org's members instead of using
 *     the index order: measured ~1.2 s.)
 *
 * Before: every user in the database was loaded and filtered in JS (200k users: 2.1 s, a 51 MB response).
 */
export async function details() {
  const [orgs] = await pool.execute(
    `SELECT o.id, o.name, (SELECT COUNT(*) FROM courses c WHERE c.org_id = o.id) AS courses
       FROM orgs o ORDER BY o.name`,
  );
  if (!orgs.length) return [];

  const [counts] = await pool.execute("SELECT org_id, role, COUNT(*) AS n FROM users GROUP BY org_id, role");
  const branch = `(SELECT id, org_id, name, email, role, reg, created_at FROM users
                    WHERE org_id = ? ORDER BY created_at DESC LIMIT ${MEMBERS_PREVIEW})`;
  const [recent] = await pool.query(orgs.map(() => branch).join(" UNION ALL "), orgs.map((o) => o.id));

  return orgs.map((o) => {
    const mine = counts.filter((c) => c.org_id === o.id);
    const count = (role) => mine.filter((c) => !role || c.role === role).reduce((sum, c) => sum + Number(c.n), 0);
    return {
      id: o.id,
      name: o.name,
      members: count(),
      users: recent.filter((u) => u.org_id === o.id).map((u) => toPublicUser({ ...u, org_name: o.name })),
      teachers: count("teacher"),
      students: count("student"),
      courses: Number(o.courses),
    };
  });
}
