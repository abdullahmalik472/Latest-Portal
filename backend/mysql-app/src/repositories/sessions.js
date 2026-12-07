// Sessions ("token families") and their refresh tokens. See database/migrations/010_refresh_tokens.sql.
import { pool } from "../db/pool.js";
import { withTransaction } from "../db/transaction.ts";
import { toPublicUser } from "./mappers.ts";

/** A new sign-in: the session row and its first refresh token, together or not at all. */
export async function createFamily({ id, userId, createdAt, expiresAt, ip, userAgent, refreshHash }) {
  await withTransaction(async (conn) => {
    await conn.execute(
      `INSERT INTO sessions (id, user_id, created_at, expires_at, last_seen_at, ip, user_agent)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [id, userId, createdAt, expiresAt, createdAt, ip, userAgent],
    );
    await conn.execute("INSERT INTO refresh_tokens (token_hash, session_id, created_at) VALUES (?, ?, ?)", [refreshHash, id, createdAt]);
  });
}

/**
 * Exchanges a refresh token for its successor. Returns what happened:
 *   { kind: "rotated", user, session }  normal case: the token is now used, nextHash is the family's new token
 *   { kind: "grace", user, session }    the token was used moments ago (two tabs refreshing at once): a new
 *                                       access token is fine, but no new refresh token (the other request has it)
 *   { kind: "reused", sessionId }       the token was used long ago: someone kept a copy. The family is revoked.
 *   { kind: "ended" }                   the session was logged out, revoked or is past its absolute expiry
 *   { kind: "invalid" }                 we never issued this token (or it was cleaned up)
 *
 * One transaction. FOR UPDATE OF rt, s locks the presented token and its session row, so two refreshes with
 * the same token run one after the other: the second one then sees used_at and becomes "grace" or "reused".
 * (Only rt and s are locked. Plain FOR UPDATE would also lock the user and org rows of the join, making
 * every refresh in an org wait for each other.)
 * "reused" RETURNS instead of throwing: withTransaction rolls back on a throw, and the revocation must commit.
 *
 * The JSDoc type lets TypeScript callers narrow on `kind` (without it, a .js file's literals widen to string).
 * @typedef {{ id: string, createdAt: Date, expiresAt: Date }} SessionInfo
 * @typedef {{ kind: "rotated" | "grace", user: import("../types/domain.ts").PublicUser, session: SessionInfo }
 *   | { kind: "reused", sessionId: string } | { kind: "ended" } | { kind: "invalid" }} RotateResult
 * @returns {Promise<RotateResult>}
 */
export function rotateRefresh({ tokenHash, nextHash, now, graceMs }) {
  return withTransaction(async (conn) => {
    const [rows] = await conn.execute(
      `SELECT rt.used_at, s.id AS session_id, s.created_at AS session_created_at, s.expires_at, s.revoked_at,
              u.id, u.org_id, u.name, u.email, u.role, u.reg, u.created_at, o.name AS org_name
         FROM refresh_tokens rt
         JOIN sessions s ON s.id = rt.session_id
         JOIN users u    ON u.id = s.user_id
         JOIN orgs o     ON o.id = u.org_id
        WHERE rt.token_hash = ?
          FOR UPDATE OF rt, s`,
      [tokenHash],
    );
    const r = rows[0];
    if (!r) return { kind: "invalid" };

    const session = { id: r.session_id, createdAt: new Date(r.session_created_at), expiresAt: new Date(r.expires_at) };
    if (r.revoked_at || session.expiresAt <= now) return { kind: "ended" };

    if (r.used_at) {
      if (now - new Date(r.used_at) <= graceMs) return { kind: "grace", user: toPublicUser(r), session };
      await conn.execute("UPDATE sessions SET revoked_at = ?, revoked_reason = 'refresh_reuse' WHERE id = ?", [now, session.id]);
      return { kind: "reused", sessionId: session.id };
    }

    await conn.execute("UPDATE refresh_tokens SET used_at = ? WHERE token_hash = ?", [now, tokenHash]);
    await conn.execute("INSERT INTO refresh_tokens (token_hash, session_id, created_at) VALUES (?, ?, ?)", [nextHash, session.id, now]);
    await conn.execute("UPDATE sessions SET last_seen_at = ? WHERE id = ?", [now, session.id]);
    return { kind: "rotated", user: toPublicUser(r), session };
  });
}

/** Logout by session id (from the access token). Already revoked sessions keep their first reason. */
export async function revoke(sessionId, now, reason) {
  await pool.execute("UPDATE sessions SET revoked_at = ?, revoked_reason = ? WHERE id = ? AND revoked_at IS NULL", [now, reason, sessionId]);
}

/** Logout by refresh token: revokes the family the token belongs to, used or not. */
export async function revokeByRefreshHash(tokenHash, now, reason) {
  await pool.execute(
    `UPDATE sessions s JOIN refresh_tokens rt ON rt.session_id = s.id
        SET s.revoked_at = ?, s.revoked_reason = ?
      WHERE rt.token_hash = ? AND s.revoked_at IS NULL`,
    [now, reason, tokenHash],
  );
}

/**
 * Removes sessions past their absolute expiry, and revoked ones after a day (kept briefly for auditing).
 * Their refresh tokens go with them (ON DELETE CASCADE). Used tokens of live sessions are kept on purpose:
 * they are what makes reuse detectable.
 */
export async function deleteExpired(now) {
  const [res] = await pool.execute("DELETE FROM sessions WHERE expires_at <= ? OR revoked_at <= ?", [now, new Date(now.getTime() - 86_400_000)]);
  return res.affectedRows;
}
