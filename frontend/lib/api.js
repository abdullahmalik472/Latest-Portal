// Thin fetch client for the two Express backends (reached through the Next.js proxy).
// The tokens live in HttpOnly cookies: this code never sees or stores them. It only reacts to a 401 by
// asking the backend to refresh (the browser sends the refresh cookie and stores the new ones by itself).

import { DB_KEYS } from "@/lib/session";

export { DB_KEYS };
export const UNAUTHORIZED_EVENT = "orgportal:unauthorized";

export class ApiError extends Error {
  constructor(message, { status = 0, code, details } = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// Calls where a 401 means "wrong credentials" or "already signed out", not "access token expired".
const NO_REFRESH = new Set(["/auth/login", "/auth/register", "/auth/refresh", "/auth/logout"]);

// One refresh at a time per backend. If five requests fail together when the access token expires, they all
// wait for the SAME refresh and then retry. Five separate refreshes would rotate the token five times (the
// backend's grace period would save us, but there is no reason to rely on it).
const refreshing = new Map();
function refreshSession(db) {
  if (!refreshing.has(db)) {
    const attempt = fetch(`/api/${db}/auth/refresh`, { method: "POST", credentials: "same-origin", cache: "no-store" })
      .then((res) => res.ok)
      .catch(() => false)
      .finally(() => refreshing.delete(db));
    refreshing.set(db, attempt);
  }
  return refreshing.get(db);
}

async function request(db, path, { method = "GET", body, signal, retried = false } = {}) {
  if (!DB_KEYS.includes(db)) throw new ApiError("Unknown database");
  let res;
  try {
    res = await fetch(`/api/${db}${path}`, {
      method,
      signal,
      credentials: "same-origin",
      cache: "no-store",
      headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === "AbortError") throw err;
    throw new ApiError("Cannot reach the server. Check your connection.", { code: "NETWORK" });
  }

  const data = res.status === 204 ? null : await res.json().catch(() => null);
  if (res.ok) return data;

  const err = data?.error;
  if (!err && res.status >= 500) {
    throw new ApiError(`The ${db === "mysql" ? "MySQL" : "Supabase"} backend is not responding. Is it running?`, { status: res.status, code: "UNAVAILABLE" });
  }
  if (res.status === 401 && !NO_REFRESH.has(path)) {
    // The access token expired (normal, every few minutes): get a new one and repeat the request once.
    if (!retried && (await refreshSession(db))) return request(db, path, { method, body, signal, retried: true });
    // The refresh failed too: the session really ended (logout elsewhere, revoked, expired). Sign the UI out.
    window.dispatchEvent(new CustomEvent(UNAUTHORIZED_EVENT, { detail: { db } }));
  }
  throw new ApiError(err?.message || "Request failed", { status: res.status, code: err?.code, details: err?.details });
}

const qs = (params) => {
  const s = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== "")).toString();
  return s ? `?${s}` : "";
};

export function createClient(db) {
  const get = (path, opts) => request(db, path, opts);
  const post = (path, body) => request(db, path, { method: "POST", body });
  return {
    db,
    me: () => get("/auth/me"),
    login: (body) => post("/auth/login", body),
    register: (body) => post("/auth/register", body),
    logout: () => request(db, "/auth/logout", { method: "POST" }),

    orgs: () => get("/orgs").then((d) => d.orgs),
    orgDetails: () => get("/orgs/details").then((d) => d.orgs),
    addOrg: (body) => post("/orgs", body),

    stats: () => get("/stats").then((d) => d.stats),
    courses: ({ mine } = {}) => get(`/courses${qs({ mine: mine ? "1" : undefined })}`).then((d) => d.courses),
    addCourse: (body) => post("/courses", body),

    users: (filters = {}) => get(`/users${qs(filters)}`).then((d) => d.users),
    addUser: (body) => post("/users", body),

    registrations: () => get("/reports/registrations"),
    migrationStatus: () => get("/migration/status"),
  };
}
