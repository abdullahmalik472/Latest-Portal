// Race-condition demo: N signups at the same moment with the SAME email and SAME password.
// The rule "every account with one email has a different password" allows exactly ONE of them.
//
//   npm run db:race-demo            (5 parallel signups, both versions)
//   npm run db:race-demo -- --n=10
//
// "unsafe" is the old code: SELECT, compare, hash, INSERT with no transaction. Every request runs its check
// before any of them has inserted, so they all pass: N accounts, rule broken.
// "safe" is services/auth.ts createAccount: the same steps inside withTransaction with SELECT ... FOR UPDATE.
// Exactly one account; the rest get PASSWORD_REUSED. "deadlock retries" shows InnoDB resolving the gap-lock
// deadlock described in createAccount, and withTransaction running the loser again.
// Rows created here use @race.test emails and are deleted at the end.
import { randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../src/config/env.js";
import { pool } from "../src/db/pool.js";
import { transactionStats } from "../src/db/transaction.ts";
import * as users from "../src/repositories/users.ts";
import { createAccount } from "../src/services/auth.ts";

if (env.isProd) {
  console.error("Refusing to run the race demo with NODE_ENV=production.");
  process.exit(1);
}

const n = Number(process.argv.find((a) => a.startsWith("--n="))?.split("=")[1] ?? 5);
const password = "SamePassw0rd";
const [[org]] = (await pool.query("SELECT id FROM orgs ORDER BY name LIMIT 1")) as unknown as [{ id: string }[]];
if (!org) throw new Error("No organization found: run npm run db:seed first");

/** The pre-fix createAccount, kept here only to show what goes wrong. */
async function unsafeCreate(email: string) {
  for (const acc of await users.findCredentialsByEmail(email)) {
    if (await bcrypt.compare(password, acc.passwordHash)) throw Object.assign(new Error("reused"), { code: "PASSWORD_REUSED" });
  }
  const passwordHash = await bcrypt.hash(password, env.BCRYPT_ROUNDS); // the race window: everyone is past the check
  return users.insert({ id: randomUUID(), orgId: org.id, name: "Race", email, passwordHash, role: "student", createdAt: new Date() });
}

const safeCreate = (email: string) => createAccount({ name: "Race", email, password, role: "student", orgId: org.id });

async function run(label: string, create: (email: string) => Promise<unknown>) {
  const email = `race-${Date.now()}-${label}@race.test`;
  const before = transactionStats.retries;
  const results = await Promise.allSettled(Array.from({ length: n }, () => create(email)));
  const created = results.filter((r) => r.status === "fulfilled").length;
  const reasons = results.flatMap((r) => (r.status === "rejected" ? [(r.reason as { code?: string }).code ?? String(r.reason)] : []));
  const [[{ total: rows }]] = (await pool.query("SELECT COUNT(*) AS total FROM users WHERE email = ?", [email])) as unknown as [{ total: number }[]];
  console.log(
    `${label.padEnd(7)} ${n} parallel signups -> ${created} created, rejected: ${JSON.stringify(reasons)}, ` +
      `rows in DB: ${rows}, deadlock retries: ${transactionStats.retries - before}  ${rows === 1 ? "OK" : "RULE BROKEN"}`,
  );
  await pool.query("DELETE FROM users WHERE email = ?", [email]);
}

try {
  await run("unsafe", unsafeCreate);
  await run("safe", safeCreate);
} finally {
  await pool.query("DELETE FROM users WHERE email LIKE ?", ["%@race.test"]);
  await pool.end();
}
