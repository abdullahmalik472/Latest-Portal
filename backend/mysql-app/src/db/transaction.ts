import type { PoolConnection } from "mysql2/promise";
import { pool } from "./pool.js";

// Errors where the whole transaction was rolled back by MySQL and simply running it again is correct.
//  1213 ER_LOCK_DEADLOCK: two transactions waited for each other's locks; InnoDB killed one of them (us).
//  1205 ER_LOCK_WAIT_TIMEOUT: a lock was held longer than innodb_lock_wait_timeout (50 s by default).
//       Note: by default a timeout only rolls back the last statement, so we roll back everything ourselves.
const RETRYABLE = new Set([1213, 1205]);

const isRetryable = (err: unknown): boolean =>
  typeof err === "object" && err !== null && "errno" in err && RETRYABLE.has(Number((err as { errno: unknown }).errno));

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Process-wide counters, so demos and logs can show how often deadlocks really happen. */
export const transactionStats = { retries: 0 };

/**
 * Runs fn inside one transaction on one dedicated connection:
 *   BEGIN -> fn(conn) -> COMMIT, or ROLLBACK if fn throws. The connection always goes back to the pool.
 *
 * Deadlocks are normal under concurrency (not a bug to "fix" once), so they are retried: fn runs again
 * from the start, after a short random pause so the two losers do not collide again in lockstep.
 * Because of that, fn must only touch the database through conn: no emails sent, no external calls
 * (they would happen once per attempt). Do slow work (bcrypt.hash) before calling, to hold locks briefly.
 */
export async function withTransaction<T>(fn: (conn: PoolConnection) => Promise<T>, { retries = 3 } = {}): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const conn = await pool.getConnection();
    try {
      await conn.beginTransaction();
      const result = await fn(conn);
      await conn.commit();
      return result;
    } catch (err) {
      await conn.rollback().catch(() => {}); // the connection may already be broken; release() still matters
      if (attempt < retries && isRetryable(err)) {
        transactionStats.retries++;
        await sleep(10 + Math.random() * 40 * (attempt + 1));
        continue;
      }
      throw err;
    } finally {
      conn.release();
    }
  }
}
