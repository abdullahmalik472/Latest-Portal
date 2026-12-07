import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { withTransaction } from "../db/transaction.ts";
import * as orgs from "../repositories/orgs.js";
import * as sessions from "../repositories/sessions.js";
import * as users from "../repositories/users.ts";
import { hashToken, newSessionToken, safeEqual } from "../utils/crypto.js";
import { HttpError, badRequest, conflict, forbidden, unauthorized } from "../utils/errors.js";
import { signJwt, verifyJwt } from "../utils/jwt.js";
import { log } from "../utils/log.js";
import type { Credentials, PublicUser } from "../types/domain.ts";
import type { CreateUserInput, LoginInput, RegisterInput } from "../validation/schemas.ts";

// Compared against when the email is unknown, so "no such email" and "wrong password" take the same time.
const DUMMY_HASH = bcrypt.hashSync("timing-equaliser-not-a-real-password", env.BCRYPT_ROUNDS);

const invalidCredentials = () => new HttpError(401, "INVALID_CREDENTIALS", "Invalid email or password");

/** Request details stored with a session. */
export interface RequestMeta {
  ip: string | null;
  userAgent: string | null;
}

interface Session {
  id: string;
  createdAt: Date;
  expiresAt: Date;
}

const sessionView = (s: Session) => ({ id: s.id, createdAt: s.createdAt.toISOString(), expiresAt: s.expiresAt.toISOString() });

const seconds = (d: Date) => Math.floor(d.getTime() / 1000);

/**
 * The access token: a signed snapshot of the user and session, valid for ACCESS_TTL_MINUTES (never past the
 * end of the session). sid/sct/sxp = session id, created, expires; user = what req.auth.user will be.
 */
function issueAccessToken(user: PublicUser, session: Session) {
  const ttl = Math.min(env.ACCESS_TTL_MINUTES * 60, seconds(session.expiresAt) - seconds(new Date()));
  return signJwt(
    { sub: user.id, sid: session.id, sct: seconds(session.createdAt), sxp: seconds(session.expiresAt), user },
    env.JWT_SECRET,
    Math.max(ttl, 1),
  );
}

/** Everything the route needs to answer a sign-in or refresh: cookies to set, and the JSON body. */
function tokensFor(user: PublicUser, session: Session, refreshToken?: string) {
  return {
    user,
    session: sessionView(session),
    access: issueAccessToken(user, session),
    refresh: refreshToken ? { token: refreshToken, expiresAt: session.expiresAt } : undefined,
  };
}

/**
 * Every possible result of checking a password. "kind" is the discriminant:
 * once you check it, TypeScript knows exactly which other fields exist.
 */
export type LoginDecision =
  | { kind: "invalid" }
  | { kind: "org_required"; orgIds: string[] }
  | { kind: "ok"; accountId: string };

/**
 * Creates an account. Rules:
 *  - the same email may exist in many orgs (and more than once in one org),
 *  - but every account with that email must have a different password.
 */
export async function createAccount({ name, email, password, role, orgId }: CreateUserInput): Promise<PublicUser> {
  if (!(await orgs.findById(orgId))) throw badRequest("ORG_NOT_FOUND", "Organization not found");

  // Slow and independent of other rows, so done before any lock is taken (locks are held as briefly as possible).
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS);

  // Check-then-insert must be one atomic step. Without the transaction + FOR UPDATE, two signups with the same
  // email and password can both run the check before either inserts, both pass, and the rule is broken.
  // FOR UPDATE makes the second signup wait at the SELECT until the first commits, then it sees the new row.
  // If both arrive before any row exists, both get the (shared) gap lock and then block each other's INSERT:
  // InnoDB detects the deadlock, rolls one back, and withTransaction retries it. The retry sees the winner's row.
  const user = await withTransaction(async (conn) => {
    for (const acc of await users.findCredentialsByEmail(email, { db: conn, lock: true })) {
      if (await bcrypt.compare(password, acc.passwordHash)) {
        throw conflict("PASSWORD_REUSED", "This password is already used by another account with this email. Choose a different one.");
      }
    }
    return users.insert({ id: randomUUID(), orgId, name, email, passwordHash, role, createdAt: new Date() }, conn);
  });
  // Narrowing: insert() returns PublicUser | null. After this check TypeScript knows it is PublicUser.
  if (!user) throw new Error("Account was created but could not be read back");
  return user;
}

/** A new sign-in: a session (token family) that ends after SESSION_TTL_HOURS whatever happens. */
async function startSession(user: PublicUser, meta: RequestMeta) {
  const refreshToken = newSessionToken();
  const now = new Date();
  const session: Session = { id: randomUUID(), createdAt: now, expiresAt: new Date(now.getTime() + env.SESSION_TTL_HOURS * 3_600_000) };
  await sessions.createFamily({
    ...session,
    userId: user.id,
    refreshHash: hashToken(refreshToken), // only the hash is stored: a database leak does not leak tokens
    ip: meta.ip ?? null,
    userAgent: meta.userAgent ?? null,
  });
  return tokensFor(user, session, refreshToken);
}

export async function register(input: RegisterInput, meta: RequestMeta) {
  if (input.role === "admin" && !safeEqual(input.adminCode ?? "", env.ADMIN_SIGNUP_CODE)) {
    throw forbidden("INVALID_ADMIN_CODE", "Invalid admin code");
  }
  const user = await createAccount(input);
  return startSession(user, meta);
}

/**
 * Pure decision: which accounts does this password unlock? No HTTP, no cookies, so it is easy to test.
 * Email + password identify the account (passwords are unique per email). Only if the password matches
 * accounts in several orgs (possible after a migration) must the caller pick one of those orgs.
 */
export async function decideLogin(candidates: Credentials[], password: string, orgId?: string): Promise<LoginDecision> {
  const matches: Credentials[] = [];
  for (const acc of candidates) if (await bcrypt.compare(password, acc.passwordHash)) matches.push(acc);
  const scoped = orgId ? matches.filter((m) => m.orgId === orgId) : matches;
  if (!scoped.length) return { kind: "invalid" };

  const orgIds = [...new Set(scoped.map((m) => m.orgId))];
  if (orgIds.length > 1) return { kind: "org_required", orgIds };

  return { kind: "ok", accountId: scoped[0].id }; // candidates are ordered oldest first
}

export async function login({ email, password, orgId }: LoginInput, meta: RequestMeta) {
  const candidates = await users.findCredentialsByEmail(email);
  if (!candidates.length) {
    await bcrypt.compare(password, DUMMY_HASH);
    throw invalidCredentials();
  }

  const decision = await decideLogin(candidates, password, orgId);
  switch (decision.kind) {
    case "invalid":
      throw invalidCredentials();

    case "org_required":
      // Narrowed: only in this branch does TypeScript allow decision.orgIds.
      throw conflict("ORG_REQUIRED", "This account exists in several organizations. Choose one.", {
        orgs: await orgs.findByIds(decision.orgIds),
      });

    case "ok": {
      const user = await users.findById(decision.accountId);
      if (!user) throw invalidCredentials(); // the account was deleted between the two queries
      return startSession(user, meta);
    }

    default: {
      // Exhaustiveness check: if a new kind is added to LoginDecision and not handled above, this line fails to compile.
      const unhandled: never = decision;
      throw new Error(`Unhandled login decision: ${JSON.stringify(unhandled)}`);
    }
  }
}

/**
 * Refresh-token rotation: every refresh token works exactly once. Using it returns a new access token AND a
 * new refresh token, and the old one is marked used. If a used token ever comes back (after the short grace
 * period for parallel tabs), two parties hold copies of it, the user and a thief, and we cannot tell which
 * one is which, so the whole family is revoked: both must sign in again, and the thief cannot.
 * The user is re-read from the database here, so role or org changes reach the next access token.
 */
export async function refresh(refreshToken: string | null | undefined) {
  if (!refreshToken) throw unauthorized();
  const next = newSessionToken();
  const result = await sessions.rotateRefresh({
    tokenHash: hashToken(refreshToken),
    nextHash: hashToken(next),
    now: new Date(),
    graceMs: env.REFRESH_GRACE_SECONDS * 1000,
  });
  switch (result.kind) {
    case "rotated":
      return tokensFor(result.user, result.session, next);
    case "grace":
      return tokensFor(result.user, result.session); // access token only; the parallel request got the new refresh token
    case "reused":
      log.warn({ sessionId: result.sessionId }, "refresh token reused: session revoked");
      throw unauthorized("For your security this session was ended. Please sign in again.");
    default:
      throw unauthorized("Your session has ended. Please sign in again.");
  }
}

/**
 * Ends the session of this browser. Revoking is what matters: the refresh token stops working at once.
 * An access token already issued keeps working until it expires (at most ACCESS_TTL_MINUTES), but the
 * route also deletes both cookies, so this browser no longer has it.
 */
export async function logout({ refreshToken, accessToken }: { refreshToken?: string | null; accessToken?: string | null }): Promise<void> {
  const now = new Date();
  if (refreshToken) await sessions.revokeByRefreshHash(hashToken(refreshToken), now, "logout");
  const claims = accessToken ? verifyJwt(accessToken, env.JWT_SECRET, { ignoreExpiry: true }) : null;
  if (typeof claims?.sid === "string") await sessions.revoke(claims.sid, now, "logout");
}

export const me = ({ user, session }: { user: PublicUser; session: Session }) => ({ user, session: sessionView(session) });

