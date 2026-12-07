import { Router } from "express";
import { authenticate } from "../middleware/auth.js";
import { accountLoginLimiter, loginLimiter, registerLimiter } from "../middleware/security.js";
import { validate } from "../middleware/validate.js";
import * as auth from "../services/auth.ts";
import { clearAuthCookies, readAccessCookie, readRefreshCookie, setAuthCookies } from "../utils/cookies.js";
import { loginSchema, registerSchema } from "../validation/schemas.ts";

const router = Router();

const meta = (req) => ({ ip: req.ip ?? null, userAgent: (req.get("user-agent") ?? "").slice(0, 255) || null });

// Tokens only ever travel in Set-Cookie headers, never in the JSON body.
const respondWithSession = (res, status, { access, refresh, user, session }) => {
  setAuthCookies(res, { access, refresh });
  res.status(status).json({ user, session });
};

router.post("/register", registerLimiter, validate(registerSchema), async (req, res) => {
  respondWithSession(res, 201, await auth.register(req.valid.body, meta(req)));
});

router.post("/login", loginLimiter, validate(loginSchema), accountLoginLimiter, async (req, res) => {
  // A fresh session on every login (no session fixation). End any previous session of this browser.
  await auth.logout({ refreshToken: readRefreshCookie(req), accessToken: readAccessCookie(req) });
  respondWithSession(res, 200, await auth.login(req.valid.body, meta(req)));
});

// Exchanges the refresh cookie for a new access token (and, normally, a new refresh token).
// Called by the browser after a 401, and by Next.js middleware before rendering a page.
router.post("/refresh", async (req, res) => {
  try {
    respondWithSession(res, 200, await auth.refresh(readRefreshCookie(req)));
  } catch (err) {
    if (err?.status === 401) clearAuthCookies(res); // dead refresh token: drop both cookies, the user must sign in
    throw err;
  }
});

router.post("/logout", async (req, res) => {
  await auth.logout({ refreshToken: readRefreshCookie(req), accessToken: readAccessCookie(req) });
  clearAuthCookies(res);
  res.status(204).end();
});

router.get("/me", authenticate, (req, res) => {
  res.json(auth.me(req.auth));
});

export default router;
