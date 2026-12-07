import type { Db } from "../db/pg.ts";
import { must, sb } from "../db/supabase.ts";
import { newRegNumber } from "../utils/crypto.js";
import { USER_COLS, clampLimit, toPublicUser, type UserRow } from "./mappers.ts";
import type { Credentials, NewUser, PublicUser, Role, UserFilter } from "../types/domain.ts";

/** Every account with this email (used for login and the password-uniqueness rule). */
export async function findCredentialsByEmail(email: string): Promise<Credentials[]> {
  const rows = must<{ id: string; org_id: string; password_hash: string; created_at: string }[]>(
    await sb.from("users").select("id, org_id, password_hash, created_at").eq("email", email).order("created_at").limit(50),
  );
  return rows.map((r) => ({ id: r.id, orgId: r.org_id, passwordHash: r.password_hash, createdAt: new Date(r.created_at) }));
}

export async function findById(id: string): Promise<PublicUser | null> {
  const row = must<UserRow | null>(await sb.from("users").select(USER_COLS).eq("id", id).maybeSingle());
  return row ? toPublicUser(row) : null;
}


/* ---------- signup inside a transaction (services/auth.ts createAccount) ---------- */

/**
 * Serializes signups for one email until the transaction ends (commit or rollback releases it).
 * Postgres advisory lock: a lock on a NUMBER, not on a row. That is what we need here, because when the first
 * account with an email is created there is no row yet to lock (MySQL solved this with a gap lock instead).
 * The two-key form namespaces it: (hash of "signup", hash of the email). Two different emails with the same
 * hash only wait for each other; correctness never depends on the hash being unique.
 */
export async function lockEmailForSignup(db: Db, email: string): Promise<void> {
  await db.query("select pg_advisory_xact_lock(hashtext('signup'), hashtext($1))", [email]);
}

/** findCredentialsByEmail, on the transaction's connection (so it sees rows committed while we waited). */
export async function findCredentialsByEmailTx(db: Db, email: string): Promise<Credentials[]> {
  const { rows } = await db.query<{ id: string; org_id: string; password_hash: string; created_at: Date }>(
    "select id, org_id, password_hash, created_at from public.users where email = $1 order by created_at limit 50",
    [email],
  );
  return rows.map((r) => ({ id: r.id, orgId: r.org_id, passwordHash: r.password_hash, createdAt: new Date(r.created_at) }));
}

/**
 * Inserts a user on the transaction's connection, allocating a unique reg number. In Postgres any error aborts the whole transaction, so a reg
 * number collision cannot be caught and retried like in MySQL. "on conflict (reg) do nothing" turns the
 * collision into "no row returned" instead of an error, and we simply try another number.
 */
export async function insertTx(db: Db, { id, orgId, name, email, passwordHash, role, createdAt }: NewUser): Promise<PublicUser> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const { rows } = await db.query<UserRow>(
      `with inserted as (
         insert into public.users (id, org_id, name, email, password_hash, role, reg, created_at)
         values ($1, $2, $3, $4, $5, $6, $7, $8)
         on conflict (reg) do nothing
         returning id, org_id, name, email, role, reg, created_at
       )
       select i.*, o.name as org_name from inserted i left join public.orgs o on o.id = i.org_id`,
      [id, orgId, name, email, passwordHash, role, newRegNumber(createdAt), createdAt],
    );
    if (rows[0]) return toPublicUser(rows[0]);
  }
  throw new Error("Could not allocate a unique registration number");
}

export async function list({ role, orgId, limit = 1000 }: UserFilter = {}): Promise<PublicUser[]> {
  let q = sb.from("users").select(USER_COLS).order("created_at", { ascending: false }).limit(clampLimit(limit));
  if (role) q = q.eq("role", role);
  if (orgId) q = q.eq("org_id", orgId);
  return must<UserRow[]>(await q).map(toPublicUser);
}

/** Same as list(), but runs as the signed-in user (db from asUser), so RLS decides which rows exist. */
export async function listVisible(db: Db, { role, orgId, limit = 1000 }: UserFilter = {}): Promise<PublicUser[]> {
  const where: string[] = [];
  const params: string[] = [];
  if (role) where.push(`u.role = $${params.push(role)}`);
  if (orgId) where.push(`u.org_id = $${params.push(orgId)}`);
  const { rows } = await db.query<UserRow>(
    `select u.id, u.org_id, u.name, u.email, u.role, u.reg, u.created_at, o.name as org_name
       from public.users u left join public.orgs o on o.id = u.org_id
      ${where.length ? `where ${where.join(" and ")}` : ""}
      order by u.created_at desc
      limit ${clampLimit(limit)}`,
    params,
  );
  return rows.map(toPublicUser);
}

/** ReturnType + Awaited: the type findById resolves to, derived from the function itself (PublicUser | null). */
export type FoundUser = Awaited<ReturnType<typeof findById>>;

/* ---------- used by the MySQL -> Supabase import ---------- */

/** One row written by the import (snake_case, as stored in Postgres). */
export interface ImportedUserRow {
  id: string;
  org_id: string | undefined;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  reg: string;
  created_at: string;
  migrated_from: "mysql";
  imported_at: string;
}

/** Inserts rows, skipping ids that already exist. Returns the ids actually inserted. */
export async function insertIgnoringExisting(rows: ImportedUserRow[]): Promise<string[]> {
  const data = must<{ id: string }[]>(await sb.from("users").upsert(rows, { onConflict: "id", ignoreDuplicates: true }).select("id"));
  return data.map((r) => r.id);
}
