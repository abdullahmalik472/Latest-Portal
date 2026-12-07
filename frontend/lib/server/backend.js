// Server-side access to the Express backends, for Server Components, layouts and Server Actions.
// The browser goes through the /api/<db>/* rewrite; server code calls the backend directly and
// forwards the user's session cookie itself.
import "server-only"; // importing this file from a Client Component fails the build
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { DB_COOKIE, accessCookieName, dbFrom } from "@/lib/session";

const API_URL = {
  mysql: process.env.MYSQL_API_URL || "http://127.0.0.1:4001",
  supabase: process.env.SUPABASE_API_URL || "http://127.0.0.1:4002",
};

/** The database the user picked (op_db cookie). */
export const currentDb = () => dbFrom(cookies().get(DB_COOKIE)?.value);

/**
 * Calls the current backend as the signed-in user. Never cached: every response is per-user, and the
 * Next.js Data Cache is shared between users (Next 14 caches fetch() by default, hence no-store).
 * Returns { ok, status, data } instead of throwing, so callers decide what an error means.
 */
export async function backendFetch(path, { method = "GET", body } = {}) {
  const db = currentDb();
  // Only the access token: API calls never need the refresh token (middleware refreshes before rendering).
  const name = accessCookieName(db);
  const token = cookies().get(name)?.value;
  const headers = {};
  if (token) headers.Cookie = `${name}=${encodeURIComponent(token)}`;
  if (body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(`${API_URL[db]}/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { ok: res.ok, status: res.status, data };
}

/**
 * Who is signed in, verified by the backend (not just "a cookie exists").
 * cache() = request memoization: the portal layout, the admin layout and pages can all call it,
 * and the backend is asked once per request.
 */
export const getSession = cache(async () => {
  // Read cookies OUTSIDE the try: during `next build`, cookies() throws a special error that tells
  // Next.js "this route is dynamic, don't prerender it". A catch-all around it would swallow that
  // signal and Next.js would try to build the dashboard as a static page with no user.
  const db = currentDb();
  try {
    const { ok, data } = await backendFetch("/auth/me");
    return ok && data?.user ? { db, user: data.user, session: data.session } : null;
  } catch {
    return null; // backend unreachable: treat as signed out; the login page shows the real error
  }
});

/**
 * For pages: the session, or a redirect to the login page. Layouts and pages render in parallel, so a page
 * cannot assume its layout's redirect already happened; this keeps every page safe on its own.
 */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/");
  return session;
}
