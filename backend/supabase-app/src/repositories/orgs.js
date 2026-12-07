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

/**
 * Every org visible to the caller, with its members and counts (admin overview). Runs as the signed-in user.
 * @param {import("../db/pg.ts").Db} db  connection from asUser()
 */
export async function details(db) {
  const { rows: orgRows } = await db.query(
    `select o.id, o.name, count(c.id) as courses
       from public.orgs o left join public.courses c on c.org_id = o.id
      group by o.id
      order by o.name`,
  );
  const { rows: userRows } = await db.query(
    "select id, org_id, name, email, role, reg, created_at from public.users order by created_at desc",
  );
  const byOrg = Map.groupBy(userRows, (u) => u.org_id);
  return orgRows.map((o) => {
    const members = (byOrg.get(o.id) ?? []).map((u) => toPublicUser({ ...u, org_name: o.name }));
    return {
      id: o.id,
      name: o.name,
      users: members,
      teachers: members.filter((u) => u.role === "teacher").length,
      students: members.filter((u) => u.role === "student").length,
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
