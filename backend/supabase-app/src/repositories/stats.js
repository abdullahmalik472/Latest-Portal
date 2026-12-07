/**
 * Dashboard counters from the dashboard_stats() database function (migration 009).
 * The function picks the scope from the caller's claims: admins get global numbers, everyone else their org.
 * @param {import("../db/pg.ts").Db} db  connection from asUser()
 */
export async function counts(db) {
  const {
    rows: [row],
  } = await db.query("select students, teachers, courses, orgs from public.dashboard_stats()");
  // count() is bigint, which pg returns as a string.
  return Object.fromEntries(Object.entries(row).map(([k, v]) => [k, Number(v)]));
}
