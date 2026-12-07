// Edge middleware: runs before any /dashboard route renders.
//
// It only checks that a session cookie EXISTS (optimistic check). It cannot tell if the session is
// still valid: that needs the backend, which app/(portal)/layout.jsx asks via getSession(), and
// every API call is checked again by Express. Middleware is a fast first gate, never the only one.
import { NextResponse } from "next/server";
import { DB_COOKIE, dbFrom, sessionCookieName } from "@/lib/session";

export function middleware(req) {
  const db = dbFrom(req.cookies.get(DB_COOKIE)?.value);
  if (req.cookies.has(sessionCookieName(db))) return NextResponse.next();

  // Signed out: go to the login page, remembering where the user wanted to go.
  const login = new URL("/", req.url);
  login.searchParams.set("next", req.nextUrl.pathname);
  return NextResponse.redirect(login);
}

// Only the portal. The login page, /api/* proxy, static files and images skip middleware entirely.
export const config = { matcher: ["/dashboard", "/dashboard/:path*"] };
