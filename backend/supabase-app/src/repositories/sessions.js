// Sessions ("token families") and their refresh tokens. See database/migrations/011_refresh_tokens.sql.
//
// Writes that must be atomic use raw SQL over the direct Postgres connection (db/pg.ts), not supabase-js:
// rotation needs a transaction with SELECT ... FOR UPDATE, and PostgREST runs every call on its own.
import { must, sb } from "../db/supabase.ts";
import { withTransaction } from "../db/pg.ts";
import { toPublicUser } from "./mappers.ts";

/** A new sign-in: the session row and its first refresh token, together or not at all. */
export async function createFamily({ id, userId, createdAt, expiresAt, ip, userAgent, refreshHash }) {
  await withTransaction(async (db) => {
    await db.query(
      `insert into public.sessions (id, user_id, created_at, expires_at, last_seen_at, ip, user_agent)
       values ($1, $2, $3, $4, $3, $5, $6)`,
      [id, userId, createdAt, expiresAt, ip, userAgent],
    );
    await db.query("insert into public.refresh_tokens (token_hash, session_id, created_at) values ($1, $2, $3)", [refreshHash, id, createdAt]);
  });
}

/**
 * Exchanges a refresh token for its successor. Same results as mysql-app (rotated / grace / reused / ended /
 * invalid); see the comment there. FOR UPDATE OF rt, s locks only the token and session rows, so concurrent
 * refreshes with one token run one after the other and the second one sees used_at.
 * @typedef {{ id: string, createdAt: Date, expiresAt: Date }} SessionInfo
 * @typedef {{ kind: "rotated" | "grace", user: import("../types/domain.ts").PublicUser, session: SessionInfo }
 *   | { kind: "reused", sessionId: string } | { kind: "ended" } | { kind: "invalid" }} RotateResult
 * @returns {Promise<RotateResult>}
 */
export function rotateRefresh({ tokenHash, nextHash, now, graceMs }) {
  return withTransaction(async (db) => {
    const { rows } = await db.query(
      `select rt.used_at, s.id as session_id, s.created_at as session_created_at, s.expires_at, s.revoked_at,
              u.id, u.org_id, u.name, u.email, u.role, u.reg, u.created_at, o.name as org_name
         from public.refresh_tokens rt
         join public.sessions s on s.id = rt.session_id
         join public.users u    on u.id = s.user_id
         left join public.orgs o on o.id = u.org_id
        where rt.token_hash = $1
          for update of rt, s`,
      [tokenHash],
    );
    const r = rows[0];
    if (!r) return { kind: "invalid" };

    const session = { id: r.session_id, createdAt: new Date(r.session_created_at), expiresAt: new Date(r.expires_at) };
    if (r.revoked_at || session.expiresAt <= now) return { kind: "ended" };

    if (r.used_at) {
      if (now - new Date(r.used_at) <= graceMs) return { kind: "grace", user: toPublicUser(r), session };
      await db.query("update public.sessions set revoked_at = $1, revoked_reason = 'refresh_reuse' where id = $2", [now, session.id]);
      return { kind: "reused", sessionId: session.id };
    }

    await db.query("update public.refresh_tokens set used_at = $1 where token_hash = $2", [now, tokenHash]);
    await db.query("insert into public.refresh_tokens (token_hash, session_id, created_at) values ($1, $2, $3)", [nextHash, session.id, now]);
    await db.query("update public.sessions set last_seen_at = $1 where id = $2", [now, session.id]);
    return { kind: "rotated", user: toPublicUser(r), session };
  });
}

/** Logout by session id (from the access token). Already revoked sessions keep their first reason. */
export async function revoke(sessionId, now, reason) {
  must(await sb.from("sessions").update({ revoked_at: now.toISOString(), revoked_reason: reason }).eq("id", sessionId).is("revoked_at", null));
}

/** Logout by refresh token: revokes the family the token belongs to, used or not. */
export async function revokeByRefreshHash(tokenHash, now, reason) {
  const row = must(await sb.from("refresh_tokens").select("session_id").eq("token_hash", tokenHash).maybeSingle());
  if (row) await revoke(row.session_id, now, reason);
}

/**
 * Removes sessions past their absolute expiry, and revoked ones after a day. Their refresh tokens go with
 * them (on delete cascade). Used tokens of live sessions are kept: they are what makes reuse detectable.
 */
export async function deleteExpired(now) {
  const dayAgo = new Date(now.getTime() - 86_400_000).toISOString();
  const { count, error } = await sb
    .from("sessions")
    .delete({ count: "exact" })
    .or(`expires_at.lte.${now.toISOString()},revoked_at.lte.${dayAgo}`);
  must({ error });
  return count ?? 0;
}
