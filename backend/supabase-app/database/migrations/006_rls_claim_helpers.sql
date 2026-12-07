-- Helpers that read the caller's identity for RLS policies.
--
-- The API runs each user request in a transaction as role `authenticated` with
-- request.jwt.claims = {"sub": <user id>, "org_id": <org id>, "app_role": "admin|teacher|student"}
-- (see src/db/pg.ts). auth.uid() / auth.jwt() are Supabase's readers for that setting, so the
-- same policies would also work for a real signed JWT later (Realtime, Storage, browser clients).
--
-- org_id and app_role are TOP-LEVEL claims. Never read them from user_metadata: users can edit
-- their own metadata through Supabase Auth, so a policy trusting it can be bypassed.
-- A Supabase Auth user (if sign-ups were ever enabled) has neither claim, so every helper below
-- returns null/false for them and the policies grant nothing.

create schema if not exists app;
revoke all on schema app from public;
grant usage on schema app to authenticated;

create or replace function app.jwt_org() returns uuid
  language sql stable set search_path = ''
  as $$ select nullif(auth.jwt() ->> 'org_id', '')::uuid $$;

create or replace function app.jwt_role() returns text
  language sql stable set search_path = ''
  as $$ select auth.jwt() ->> 'app_role' $$;

create or replace function app.is_admin() returns boolean
  language sql stable set search_path = ''
  as $$ select coalesce(auth.jwt() ->> 'app_role' = 'admin', false) $$;

revoke execute on all functions in schema app from public;
grant execute on function app.jwt_org(), app.jwt_role(), app.is_admin() to authenticated;
