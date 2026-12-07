import { env } from "../config/env.js";

// HttpOnly: invisible to JavaScript (XSS cannot steal it).
// SameSite=Strict: never sent on cross-site requests (CSRF).
// Path=/: also sent with page requests, so Next.js middleware and Server Components can read it
// (they forward it to this backend). It stays HttpOnly: browser JavaScript still cannot read it.
const base = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "strict",
  path: "/",
});

export const readSessionCookie = (req) => {
  const v = req.cookies?.[env.SESSION_COOKIE];
  return typeof v === "string" && v.length > 0 && v.length <= 128 ? v : null;
};

export const setSessionCookie = (res, token, expiresAt) => res.cookie(env.SESSION_COOKIE, token, { ...base(), expires: expiresAt });

export const clearSessionCookie = (res) => res.clearCookie(env.SESSION_COOKIE, base());
