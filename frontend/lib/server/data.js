// Data loaders for Server Components. Each throws on failure, so the nearest error.jsx boundary shows
// the error (and its Retry re-runs the server render) instead of every page handling it by hand.
import "server-only";
import { cache } from "react";
import { DB_KEYS } from "@/lib/session";
import { backendFetch } from "./backend";

async function load(path, pick) {
  const { ok, status, data } = await backendFetch(path);
  if (!ok) throw new Error(data?.error?.message ?? `Request failed (${status})`);
  return pick(data);
}

export const getStats = () => load("/stats", (d) => d.stats);
export const getCourses = ({ mine = false } = {}) => load(`/courses${mine ? "?mine=1" : ""}`, (d) => d.courses);
export const getOrgDetails = () => load("/orgs/details", (d) => d.orgs);
export const getUsers = ({ orgId } = {}) => load(`/users${orgId ? `?orgId=${encodeURIComponent(orgId)}` : ""}`, (d) => d.users);
// cache(): several components on the reports page need this response; one backend call per request serves all.
export const getRegistrations = cache(() => load("/reports/registrations", (d) => d));
export const getMigrationStatus = () => load("/migration/status", (d) => d);

const API_URL = {
  mysql: process.env.MYSQL_API_URL || "http://127.0.0.1:4001",
  supabase: process.env.SUPABASE_API_URL || "http://127.0.0.1:4002",
};

/** Tag shared by every cached copy of the public org list; actions.js calls revalidateTag(ORGS_TAG). */
export const ORGS_TAG = "orgs";

/**
 * Public organization names for the sign-up form, from BOTH backends (the user may switch).
 * This is the one place we DO cache: the list is the same for every visitor and has no cookies,
 * so the Data Cache may share it. next.revalidate = ISR: reuse for 5 minutes, then refresh in the
 * background. tags let a mutation (creating an org) refresh it immediately.
 * A backend that is down (e.g. during `docker build`) gives null: the form then loads the list itself.
 */
export async function getPublicOrgs() {
  const entries = await Promise.all(
    DB_KEYS.map(async (db) => {
      try {
        const res = await fetch(`${API_URL[db]}/api/orgs`, { next: { revalidate: 300, tags: [ORGS_TAG] } });
        return [db, res.ok ? (await res.json()).orgs : null];
      } catch {
        return [db, null];
      }
    }),
  );
  return Object.fromEntries(entries);
}
