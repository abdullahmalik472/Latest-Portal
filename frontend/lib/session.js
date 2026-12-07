// Cookie names shared by the browser code, Server Components and middleware (Edge runtime).
// Keep this file free of Node/React imports so middleware can use it.

export const DB_KEYS = ["mysql", "supabase"];

/** Which backend the UI talks to. A UI preference, not a secret: readable by JS, sent to the server. */
export const DB_COOKIE = "op_db";

/** HttpOnly access token (short-lived JWT) each backend sets (ACCESS_COOKIE in the backend .env). */
export const accessCookieName = (db) => `op_at_${db}`;

/** HttpOnly refresh token (rotated on every use) each backend sets (REFRESH_COOKIE in the backend .env). */
export const refreshCookieName = (db) => `op_rt_${db}`;

export const dbFrom = (value) => (DB_KEYS.includes(value) ? value : "mysql");

/** Only same-app dashboard paths: never an absolute URL or "//evil.com" (open-redirect guard). */
export const safeNext = (value) => (typeof value === "string" && /^\/dashboard(\/[\w-]*)*$/.test(value) ? value : "/dashboard");
