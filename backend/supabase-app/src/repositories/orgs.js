import { isUniqueViolation, must, sb } from "../db/supabase.ts";
import { conflict } from "../utils/errors.js";
import { toPublicUser } from "./mappers.ts";

export async function list() {
  return must(await sb.from("orgs").select("id, name").order("name"));
}

export async function findById(id) {
  return must(await sb.from("orgs").select("id, name").eq("id", id).maybeSingle());
}

export async function findByIds(ids) {
  if (!ids.length) return [];
  return must(await sb.from("orgs").select("id, name").in("id", ids).order("name"));
}

/**
 * Runs as the signed-in user: RLS (orgs_insert_admin) only lets admins insert.
 * @param {import("../db/pg.ts").Db} db  connection from asUser()
 */
export async function insert(db, { id, name, createdAt }) {
  try {
    await db.query("insert into public.orgs (id, name, created_at) values ($1, $2, $3)", [id, name, createdAt]);
  } catch (err) {
    if (isUniqueViolation(err, "orgs_name_key_uq")) throw conflict("ORG_EXISTS", "This organization already exists");
    throw err;
  }
  return { id, name };
}

/** How many of the newest members each org card shows. The full list is the paginated /users?orgId=. */
export const MEMBERS_PREVIEW = 20;

/**
 * Every org visible to the caller, with its counts and newest members (admin overview). Runs as the
 * signed-in user, so RLS still decides what is visible. Same response as mysql-app: `members` is the real
 * count, `users` only the newest MEMBERS_PREVIEW. Before, every user in the database was loaded.
 *
 * Postgres differs from MySQL here: for a LATERAL subquery with "order by created_at desc limit 20" it can
 * read users_org_created_idx (migration 012) in order and stop after 20 rows per org, with no sort, so one
 * query does what mysql-app needs a UNION ALL for. (Checked with EXPLAIN. On a tiny table the planner still
 * picks a sequential scan, which is the right call for 20 rows.)
 * @param {import("../db/pg.ts").Db} db  connection from asUser()
 */
export async function details(db) {
  // Sequential on purpose: one connection (inside asUser's transaction) runs one query at a time anyway.
  const { rows: orgRows } = await db.query(
    `select o.id, o.name, (select count(*) from public.courses c where c.org_id = o.id) as courses
       from public.orgs o
      order by o.name`,
  );
  const { rows: counts } = await db.query("select org_id, role, count(*) as n from public.users group by org_id, role");
  const { rows: recent } = await db.query(
    `select m.*
       from public.orgs o
      cross join lateral (
        select u.id, u.org_id, u.name, u.email, u.role, u.reg, u.created_at
          from public.users u
         where u.org_id = o.id
         order by u.created_at desc
         limit ${MEMBERS_PREVIEW}
      ) m`,
  );
  const recentByOrg = Map.groupBy(recent, (u) => u.org_id);
  return orgRows.map((o) => {
    const mine = counts.filter((c) => c.org_id === o.id);
    const count = (role) => mine.filter((c) => !role || c.role === role).reduce((sum, c) => sum + Number(c.n), 0);
    return {
      id: o.id,
      name: o.name,
      members: count(),
      users: (recentByOrg.get(o.id) ?? []).map((u) => toPublicUser({ ...u, org_name: o.name })),
      teachers: count("teacher"),
      students: count("student"),
      courses: Number(o.courses),
    };
  });
}

/* ---------- used by the MySQL -> Supabase import ---------- */
const keyOf = (name) => name.trim().toLowerCase();

/** Returns a Map(name_key -> org id), creating any organizations that do not exist yet. */
export async function ensureByNames(names) {
  const wanted = new Map(names.map((n) => [keyOf(n), n.trim()])); // name_key -> display name
  const load = async () => must(await sb.from("orgs").select("id, name_key").in("name_key", [...wanted.keys()]));

  let found = await load();
  const have = new Set(found.map((o) => o.name_key));
  const missing = [...wanted].filter(([key]) => !have.has(key)).map(([, name]) => ({ name }));
  if (missing.length) {
    // ignoreDuplicates: a concurrent import creating the same org is harmless.
    must(await sb.from("orgs").upsert(missing, { onConflict: "name_key", ignoreDuplicates: true }));
    found = await load();
  }
  return new Map(found.map((o) => [o.name_key, o.id]));
}

export { keyOf as orgKey };
