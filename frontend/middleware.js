// Edge middleware: runs before any /dashboard route renders (pages, client navigations, Server Actions).
//
// Its job is to make sure the request reaches the page with a usable access token:
//   1. access token present and not about to expire  -> continue
//   2. otherwise, refresh token present              -> refresh it with the backend HERE, then continue
//   3. neither                                       -> login page
// Refreshing here, before rendering, matters: Server Components cannot set cookies, so if the access token
// expired while the user was away, nothing during rendering could fix it.
//
// It does NOT verify the JWT signature (it only reads `exp` to decide whether to refresh). The backend
// verifies every token on every API call; middleware is a fast first gate, never the only one.
import { NextResponse } from "next/server";
import { DB_COOKIE, accessCookieName, dbFrom, refreshCookieName } from "@/lib/session";

const API_URL = {
  mysql: process.env.MYSQL_API_URL || "http://127.0.0.1:4001",
  supabase: process.env.SUPABASE_API_URL || "http://127.0.0.1:4002",
};

/** Seconds until the JWT's exp claim. Decoded, not verified: only used to decide whether to refresh. */
function secondsLeft(jwt) {
  try {
    const payload = jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    return JSON.parse(atob(payload)).exp - Date.now() / 1000;
  } catch {
    return 0;
  }
}

/** Every Set-Cookie header of a response (getSetCookie where available, else split the joined header). */
function setCookies(res) {
  if (typeof res.headers.getSetCookie === "function") return res.headers.getSetCookie();
  const joined = res.headers.get("set-cookie");
  return joined ? joined.split(/,(?=\s*[\w-]+=)/) : []; // "Expires=Thu, 01 Jan" commas are not followed by name=
}

/**
 * Continue to the page with the new tokens, in two places:
 *  - the REQUEST, because Server Components read cookies() from it and it still carries the old tokens;
 *  - the RESPONSE, so the browser stores them (the backend's Set-Cookie lines are passed on unchanged,
 *    with the HttpOnly/Secure/SameSite/Expires flags the backend chose).
 */
function continueWithTokens(req, cookieLines) {
  const jar = new Map(req.cookies.getAll().map((c) => [c.name, c.value]));
  for (const line of cookieLines) {
    const pair = line.split(";")[0];
    const eq = pair.indexOf("=");
    jar.set(pair.slice(0, eq).trim(), pair.slice(eq + 1));
  }
  const headers = new Headers(req.headers);
  headers.set("cookie", [...jar].map(([k, v]) => `${k}=${v}`).join("; "));

  const res = NextResponse.next({ request: { headers } });
  for (const line of cookieLines) res.headers.append("set-cookie", line);
  return res;
}

function toLogin(req) {
  const login = new URL("/", req.url);
  login.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(login);
}

export async function middleware(req) {
  const db = dbFrom(req.cookies.get(DB_COOKIE)?.value);
  const access = req.cookies.get(accessCookieName(db))?.value;
  // 30 s of margin: a token that expires while the page is rendering would fail halfway through.
  if (access && secondsLeft(access) > 30) return NextResponse.next();

  const refresh = req.cookies.get(refreshCookieName(db))?.value;
  if (!refresh) return toLogin(req);

  // Server-to-server call: no Origin header (the backend's CSRF guard only rejects foreign origins).
  const res = await fetch(`${API_URL[db]}/api/auth/refresh`, {
    method: "POST",
    headers: { cookie: `${refreshCookieName(db)}=${refresh}` },
    cache: "no-store",
  }).catch(() => null);

  if (res?.ok) return continueWithTokens(req, setCookies(res));
  if (res?.status === 401) {
    // The refresh token is dead (logged out, expired or revoked): sign-in needed. Drop the stale cookies too.
    const out = toLogin(req);
    for (const line of setCookies(res)) out.headers.append("set-cookie", line);
    return out;
  }
  // Backend unreachable or failing: let the page render, so it shows the real error instead of a login loop.
  return NextResponse.next();
}

// Only the portal. The login page, /api/* proxy, static files and images skip middleware entirely.
export const config = { matcher: ["/dashboard", "/dashboard/:path*"] };
