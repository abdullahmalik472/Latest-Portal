import { env } from "../config/env.js";

// Both tokens live in cookies with the same protections:
// HttpOnly: invisible to JavaScript (XSS cannot steal them).
// SameSite=Strict: never sent on cross-site requests (CSRF).
// Path=/: also sent with page requests, so Next.js middleware can refresh before a page renders and
// Server Components can forward the access token to this backend.
const base = () => ({
  httpOnly: true,
  secure: env.COOKIE_SECURE,
  sameSite: "strict",
  path: "/",
});

const read = (req, name, max) => {
  const v = req.cookies?.[name];
  return typeof v === "string" && v.length > 0 && v.length <= max ? v : null;
};

/** The access token (a JWT, a few hundred bytes). */
export const readAccessCookie = (req) => read(req, env.ACCESS_COOKIE, 4096);
/** The refresh token (43 random characters). */
export const readRefreshCookie = (req) => read(req, env.REFRESH_COOKIE, 128);

/**
 * Sets the access cookie and, when given, the refresh cookie. Each cookie expires with its token, so the
 * browser drops an expired access token by itself (middleware then sees "no access token" and refreshes).
 */
export function setAuthCookies(res, { access, refresh }) {
  res.cookie(env.ACCESS_COOKIE, access.token, { ...base(), expires: access.expiresAt });
  if (refresh) res.cookie(env.REFRESH_COOKIE, refresh.token, { ...base(), expires: refresh.expiresAt });
}

export function clearAuthCookies(res) {
  res.clearCookie(env.ACCESS_COOKIE, base());
  res.clearCookie(env.REFRESH_COOKIE, base());
}
