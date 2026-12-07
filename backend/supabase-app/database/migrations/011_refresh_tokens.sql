-- Short-lived access tokens + rotating refresh tokens (same design as mysql-app migration 010).
--
-- sessions becomes the token FAMILY: one row per sign-in on one device. It no longer holds a token itself.
--   expires_at  absolute end of the sign-in (SESSION_TTL_HOURS); no refresh can extend it.
--   revoked_at  set on logout, or when a refresh token is reused (theft signal).
-- refresh_tokens holds every refresh token the family was ever given (SHA-256 only):
--   used_at is null      the one current token
--   used_at is not null  already exchanged; presenting it again after the grace period revokes the family.
-- Old opaque session tokens cannot be converted, so existing sessions are removed: everyone signs in once more.
-- Postgres DDL is transactional: if any statement fails, none of this file is applied.
delete from public.sessions;

alter table public.sessions
  drop constraint if exists sessions_token_uq,
  drop column if exists token_hash,
  add column if not exists revoked_at     timestamptz null,
  add column if not exists revoked_reason text null;

create table if not exists public.refresh_tokens (
  token_hash  text primary key,
  session_id  uuid not null,
  created_at  timestamptz not null,
  used_at     timestamptz null,
  constraint refresh_tokens_session_fk foreign key (session_id) references public.sessions (id) on delete cascade
);
create index if not exists refresh_tokens_session_idx on public.refresh_tokens (session_id);

-- Server-only table: no access for the anon / authenticated API roles, like sessions.
alter table public.refresh_tokens enable row level security;
revoke all on public.refresh_tokens from anon, authenticated;
