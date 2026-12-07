// Walks through access/refresh tokens against a RUNNING backend and checks every step.
//
//   npm run refresh:demo                                   (backend on its default port, demo seed loaded)
//   BASE=http://localhost:4101 GRACE=1 npm run refresh:demo
//
// GRACE must match the server's REFRESH_GRACE_SECONDS: step 6 waits it out to show reuse detection.
// Start the server with REFRESH_GRACE_SECONDS=1 to keep the demo fast.
import { env } from "../src/config/env.js";

const BASE = process.env.BASE ?? `http://localhost:${env.PORT}`;
const GRACE = Number(process.env.GRACE ?? env.REFRESH_GRACE_SECONDS);
const ORIGIN = env.ALLOWED_ORIGINS[0];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** A tiny cookie jar: what the browser would store from Set-Cookie headers. */
const jar = (initial = {}) => ({ ...initial });
const header = (j) => Object.entries(j).map(([k, v]) => `${k}=${v}`).join("; ");
function store(j, res) {
  for (const c of res.headers.getSetCookie()) {
    const [pair, ...attrs] = c.split(";");
    const [name, value] = [pair.slice(0, pair.indexOf("=")), pair.slice(pair.indexOf("=") + 1)];
    const expired = attrs.some((a) => /expires=thu, 01 jan 1970/i.test(a.trim()));
    if (expired || !value) delete j[name];
    else j[name] = value;
  }
}

async function call(j, method, path, body) {
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: { Origin: ORIGIN, Cookie: header(j), ...(body && { "Content-Type": "application/json" }) },
    body: body && JSON.stringify(body),
  });
  store(j, res);
  const data = res.status === 204 ? null : await res.json().catch(() => null);
  return { status: res.status, code: data?.error?.code, data };
}

let failed = 0;
const check = (label, ok, extra = "") => {
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${extra ? `  (${extra})` : ""}`);
};

const A = env.ACCESS_COOKIE;
const R = env.REFRESH_COOKIE;

// 1. Sign in: two cookies.
const browser = jar();
const login = await call(browser, "POST", "/auth/login", { email: "admin@nova.edu", password: "Admin@12345" });
check("login sets an access and a refresh cookie", login.status === 200 && browser[A] && browser[R], `status ${login.status}`);
const [, payload] = browser[A].split(".");
const claims = JSON.parse(Buffer.from(payload, "base64url").toString());
check("access token is a readable (not secret) JWT", claims.user?.email === "admin@nova.edu", `exp in ${claims.exp - claims.iat} s`);

// 2. The access token alone authenticates: no database lookup on this request.
let me = await call(browser, "GET", "/auth/me");
check("GET /me with the access token", me.status === 200 && me.data.user.email === "admin@nova.edu");

// 3. A changed claim breaks the signature; "alg":"none" is refused outright.
const forged = jar({ [A]: `${browser[A].split(".")[0]}.${Buffer.from(JSON.stringify({ ...claims, user: { ...claims.user, role: "admin", email: "x@x" } })).toString("base64url")}.${browser[A].split(".")[2]}` });
check("tampered payload is rejected", (await call(forged, "GET", "/auth/me")).status === 401);
const none = jar({ [A]: `${Buffer.from('{"alg":"none","typ":"JWT"}').toString("base64url")}.${payload}.` });
check('"alg":"none" token is rejected', (await call(none, "GET", "/auth/me")).status === 401);

// 4. Rotation: the refresh token changes on every use.
const firstRefresh = browser[R];
let r = await call(browser, "POST", "/auth/refresh");
check("refresh returns new tokens", r.status === 200 && browser[R] && browser[R] !== firstRefresh);

// 5. Two tabs refreshing with the same token at once: the second is inside the grace period.
const tab2 = jar({ [R]: firstRefresh });
r = await call(tab2, "POST", "/auth/refresh");
check("same token again within the grace period: access token only", r.status === 200 && tab2[A] && tab2[R] === firstRefresh);

// 6. The old token comes back later: theft signal, the whole family is revoked.
await sleep(GRACE * 1000 + 500);
const thief = jar({ [R]: firstRefresh });
r = await call(thief, "POST", "/auth/refresh");
check("old token replayed after the grace period is refused", r.status === 401, r.data?.error?.message);
r = await call(browser, "POST", "/auth/refresh");
check("...and the legitimate newest token is now dead too (family revoked)", r.status === 401 && !browser[R]);

// 7. Logout revokes the refresh token at once; the access token cookie is deleted.
const b2 = jar();
await call(b2, "POST", "/auth/login", { email: "admin@nova.edu", password: "Admin@12345" });
const kept = { ...b2 };
r = await call(b2, "POST", "/auth/logout");
check("logout clears both cookies", r.status === 204 && !b2[A] && !b2[R]);
r = await call(jar({ [R]: kept[R] }), "POST", "/auth/refresh");
check("refresh token is dead after logout", r.status === 401);
me = await call(jar({ [A]: kept[A] }), "GET", "/auth/me");
check("a copied access token still works until it expires (the stateless trade-off)", me.status === 200);

console.log(failed ? `\n${failed} check(s) failed` : "\nAll checks passed");
process.exit(failed ? 1 : 0);
