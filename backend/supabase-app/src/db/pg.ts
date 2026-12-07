// Direct Postgres access for user requests, so Row Level Security applies to them.
//
// supabase-js (db/supabase.ts) uses the service-role key, which BYPASSES RLS. It stays for work that
// has no signed-in user: login, sessions, the public org list, cron jobs, the MySQL import.
// Everything a signed-in user does goes through asUser(), which runs as role `authenticated` with the
// user's identity in request.jwt.claims, exactly what PostgREST does for a JWT. The policies in
// database/migrations/007 then filter every query, even if the code forgets a WHERE.
import { readFileSync } from "node:fs";
import pg from "pg";
import { env } from "../config/env.js";
import { badRequest, forbidden } from "../utils/errors.js";
import type { PublicUser } from "../types/domain.ts";

/** TLS settings for a Supabase connection string. */
function pgSsl(url: string): pg.PoolConfig["ssl"] {
  const host = new URL(url).hostname;
  if (["localhost", "127.0.0.1"].includes(host)) return false;
  if (env.SUPABASE_DB_SSL_CA) return { ca: readFileSync(env.SUPABASE_DB_SSL_CA, "utf8") }; // encrypted + verified
  return { rejectUnauthorized: false }; // encrypted, certificate not verified
}

let pool: pg.Pool | undefined;

function getPool(): pg.Pool {
  if (!env.SUPABASE_DB_URL) throw new Error("SUPABASE_DB_URL is required: user requests run through RLS over a direct connection");
  pool ??= new pg.Pool({
    connectionString: env.SUPABASE_DB_URL,
    ssl: pgSsl(env.SUPABASE_DB_URL),
    // Small on purpose: Supabase limits connections per project (shared with the dashboard, Realtime...).
    max: 5,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 5_000,
  });
  return pool;
}

export type Db = pg.PoolClient;

/** Postgres errors we turn into client errors instead of a 500. */
function translate(err: unknown): unknown {
  const code = (err as { code?: string })?.code;
  if (code === "OP001") return badRequest("TEACHER_NOT_IN_ORG", "Pick a teacher from this organization (add one first if none exist)");
  if (code === "42501") return forbidden(); // RLS "new row violates row-level security policy" / permission denied
  return err;
}

/**
 * Runs fn inside one transaction as the given user. Every query on `db` is filtered by RLS.
 * Claims are set with is_local = true, so they vanish at COMMIT/ROLLBACK and can never leak to the
 * next request that borrows this pooled connection.
 */
export function asUser<T>(user: PublicUser, fn: (db: Db) => Promise<T>): Promise<T> {
  return withClaims({ sub: user.id, org_id: user.orgId, app_role: user.role }, fn);
}

/**
 * The building block of asUser(): any claims (even none, to act as an unknown caller).
 * commit: false always rolls back, used by database/rls-check.js to test policies without changing data.
 * Errors are returned untranslated when commit is false, so tests can inspect the SQLSTATE.
 */
export async function withClaims<T>(claims: Record<string, string>, fn: (db: Db) => Promise<T>, { commit = true } = {}): Promise<T> {
  const db = await getPool().connect();
  try {
    await db.query("begin");
    await db.query("select set_config('role', 'authenticated', true), set_config('request.jwt.claims', $1, true)", [
      JSON.stringify({ ...claims, role: "authenticated" }),
    ]);
    const result = await fn(db);
    await db.query(commit ? "commit" : "rollback");
    return result;
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw commit ? translate(err) : err;
  } finally {
    db.release();
  }
}

/**
 * A transaction as the server itself (the connection's own role, which owns the tables, so RLS does not apply).
 * Only for work with no signed-in user that needs row locks or several statements to commit together,
 * such as refresh-token rotation. Everything a user does goes through asUser() instead.
 */
export async function withTransaction<T>(fn: (db: Db) => Promise<T>): Promise<T> {
  const db = await getPool().connect();
  try {
    await db.query("begin");
    const result = await fn(db);
    await db.query("commit");
    return result;
  } catch (err) {
    await db.query("rollback").catch(() => {});
    throw err;
  } finally {
    db.release();
  }
}

export async function closePool(): Promise<void> {
  await pool?.end();
}
