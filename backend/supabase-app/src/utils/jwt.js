// Minimal JSON Web Tokens (HS256) with node:crypto. No library: the format is small, and seeing it is the point.
//
// A JWT is three base64url parts joined by dots:  header . payload . signature
//   header     {"alg":"HS256","typ":"JWT"}
//   payload    the claims, e.g. {"sub":"<user id>","exp":1767000000}. Only ENCODED, not encrypted:
//              anyone holding the token can read it, so never put secrets in it.
//   signature  HMAC-SHA256(header.payload, secret). Without the secret nobody can change a claim and
//              produce a matching signature, which is why the server can trust the claims without a DB lookup.
import { createHmac, timingSafeEqual } from "node:crypto";

const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString("base64url");
const HEADER = b64({ alg: "HS256", typ: "JWT" });
const sign = (data, secret) => createHmac("sha256", secret).update(data).digest();

/** Signs claims for ttlSeconds. Returns the token and its expiry. */
export function signJwt(claims, secret, ttlSeconds, now = Date.now()) {
  const iat = Math.floor(now / 1000);
  const exp = iat + ttlSeconds;
  const body = `${HEADER}.${b64({ ...claims, iat, exp })}`;
  return { token: `${body}.${sign(body, secret).toString("base64url")}`, expiresAt: new Date(exp * 1000) };
}

/**
 * Returns the claims, or null for anything not signed by us or expired.
 * The header is compared to the exact one we produce, so a token claiming {"alg":"none"} or another
 * algorithm is rejected (the classic "alg confusion" attack never reaches the signature check).
 * ignoreExpiry is only for logout: an expired but genuine token still tells us which session to revoke.
 */
export function verifyJwt(token, secret, { ignoreExpiry = false, now = Date.now() } = {}) {
  if (typeof token !== "string" || token.length > 4096) return null;
  const [header, payload, signature, extra] = token.split(".");
  if (extra !== undefined || header !== HEADER || !payload || !signature) return null;

  const expected = sign(`${header}.${payload}`, secret);
  const given = Buffer.from(signature, "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;

  let claims;
  try {
    claims = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (typeof claims?.exp !== "number") return null;
  if (!ignoreExpiry && claims.exp * 1000 <= now) return null;
  return claims;
}
