import "dotenv/config";
import { randomBytes } from "node:crypto";
import { z } from "zod";

// Empty strings in .env mean "not set".
const optional = (schema) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());
const list = (def) => z.string().default(def).transform((s) => s.split(",").map((x) => x.trim()).filter(Boolean));

function parseTrustProxy(v) {
  if (v === "true") return true;
  if (v === "false") return false;
  if (/^\d+$/.test(v)) return Number(v);
  return v;
}

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),
  HOST: z.string().default("127.0.0.1"),
  PORT: z.coerce.number().int().positive().default(4002),
  ALLOWED_ORIGINS: list("http://localhost:3000"),
  TRUST_PROXY: z.string().default("loopback").transform(parseTrustProxy),
  LOG_LEVEL: z.enum(["trace", "debug", "info", "warn", "error", "fatal", "silent"]).default("info"),
  // Human-readable coloured logs (needs the pino-pretty dev dependency). Defaults to true outside production.
  LOG_PRETTY: optional(z.enum(["true", "false"])),

  SUPABASE_URL: z.url(),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20, "copy the service_role key from Project Settings -> API"),
  // Direct Postgres connection: schema migrations, and every signed-in request (run as role `authenticated`
  // so Row Level Security applies, see src/db/pg.ts). Required for the API to serve logged-in users.
  SUPABASE_DB_URL: optional(z.string().regex(/^postgres(ql)?:\/\//, "must be a postgres:// connection string")),
  SUPABASE_DB_SSL_CA: optional(z.string()),

  // Two HttpOnly cookies per backend (Path=/, so Next.js middleware and Server Components can read them).
  // Names differ per backend so both can be signed in side by side. SESSION_COOKIE from older .env files is ignored.
  ACCESS_COOKIE: z.string().regex(/^[A-Za-z0-9_-]+$/).default("op_at_supabase"),
  REFRESH_COOKIE: z.string().regex(/^[A-Za-z0-9_-]+$/).default("op_rt_supabase"),
  // Signs access tokens. Required in production; at least 32 random characters, e.g. openssl rand -base64 48.
  JWT_SECRET: optional(z.string().min(32, "must be at least 32 characters")),
  // Access token lifetime: how long a logout or role change can take to reach a token already issued.
  ACCESS_TTL_MINUTES: z.coerce.number().int().min(1).max(60).default(15),
  // Two requests refreshing with the same token this close together are a race (two tabs), not theft.
  REFRESH_GRACE_SECONDS: z.coerce.number().int().min(0).max(60).default(10),
  COOKIE_SECURE: optional(z.enum(["true", "false"])),
  SESSION_TTL_HOURS: z.coerce.number().positive().max(168).default(8),
  BCRYPT_ROUNDS: z.coerce.number().int().min(10).max(15).default(12),
  ADMIN_SIGNUP_CODE: z.string().min(8, "must be at least 8 characters"),

  CRON_TIMEZONE: z.string().default("UTC"),
  REPORT_CRON: z.string().default("0 * * * *"),
  SESSION_CLEANUP_CRON: z.string().default("30 3 * * *"),

  MIGRATION_TOKEN: optional(z.string().min(32, "must be at least 32 characters")),
}).superRefine((e, ctx) => {
  if (e.NODE_ENV === "production" && !e.JWT_SECRET) {
    ctx.addIssue({ code: "custom", path: ["JWT_SECRET"], message: "is required in production" });
  }
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error("Invalid environment configuration (see .env.example):");
  for (const issue of parsed.error.issues) console.error(`  - ${issue.path.join(".")}: ${issue.message}`);
  process.exit(1);
}

const e = parsed.data;
export const env = Object.freeze({
  ...e,
  isProd: e.NODE_ENV === "production",
  // Development without JWT_SECRET: a random secret per process. Restarting the server invalidates every
  // access token, and the client silently refreshes: a free demo of why access tokens can be short-lived.
  JWT_SECRET: e.JWT_SECRET ?? randomBytes(48).toString("base64url"),
  COOKIE_SECURE: e.COOKIE_SECURE ? e.COOKIE_SECURE === "true" : e.NODE_ENV === "production",
  LOG_PRETTY: e.LOG_PRETTY ? e.LOG_PRETTY === "true" : e.NODE_ENV !== "production",
});

export const DB_NAME = "supabase";
