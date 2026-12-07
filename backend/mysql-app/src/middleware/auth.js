import { env } from "../config/env.js";
import { readAccessCookie } from "../utils/cookies.js";
import { HttpError, forbidden } from "../utils/errors.js";
import { verifyJwt } from "../utils/jwt.js";

/**
 * Resolves the access token to { user, session } on req.auth, or responds 401.
 *
 * No database query: the signature proves we issued the token, and the claims carry everything the
 * handlers need. The price is that a logout, a revoked session or a role change only takes effect when this
 * token expires (ACCESS_TTL_MINUTES) and the client has to refresh: the refresh is where the database is
 * checked. Short-lived access token + long-lived, checked refresh token = fast requests, bounded staleness.
 */
export function authenticate(req, _res, next) {
  const token = readAccessCookie(req);
  const claims = token && verifyJwt(token, env.JWT_SECRET);
  if (!claims?.user || !claims.sid) {
    // TOKEN_EXPIRED tells the client "refresh and retry", not "show the login page".
    throw new HttpError(401, token ? "TOKEN_EXPIRED" : "UNAUTHENTICATED", "Please sign in");
  }
  req.auth = {
    user: claims.user,
    session: { id: claims.sid, createdAt: new Date(claims.sct * 1000), expiresAt: new Date(claims.sxp * 1000) },
  };
  next();
}

export const requireRole = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.auth?.user?.role)) throw forbidden();
  next();
};
