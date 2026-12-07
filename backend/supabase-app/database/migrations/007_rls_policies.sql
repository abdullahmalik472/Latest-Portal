-- Row Level Security policies: who may see / change which rows.
--
-- Two layers, both required:
--   GRANT  decides which TABLES and COLUMNS a role may touch at all (no grant = "permission denied").
--   POLICY decides which ROWS (USING = rows you can see/update/delete, WITH CHECK = rows you may write).
-- Policies for the same command are OR'ed. No policy = no rows.
--
-- Access model (matches services/portal.js):
--   admin    sees and manages everything (platform-wide administrator)
--   teacher  sees their org; creates/edits/deletes only their own courses
--   student  sees their org's courses and teachers; only their own user row
--
-- Function calls are wrapped as (select fn()) so Postgres evaluates them once per query,
-- not once per row.
-- service_role (used for login, sessions, jobs) has BYPASSRLS and is unaffected.

-- ---------- orgs ----------
grant select on public.orgs to authenticated;
grant insert (id, name, created_at) on public.orgs to authenticated;  -- name_key is generated

create policy orgs_select on public.orgs for select to authenticated
  using ((select app.is_admin()) or id = (select app.jwt_org()));

create policy orgs_insert_admin on public.orgs for insert to authenticated
  with check ((select app.is_admin()));

-- ---------- users ----------
-- Column grants: password_hash and the migration bookkeeping columns are simply not readable.
grant select (id, org_id, name, email, role, reg, created_at) on public.users to authenticated;
grant update (name) on public.users to authenticated;  -- nobody can change their own role or org

create policy users_select_self on public.users for select to authenticated
  using (id = (select auth.uid()));

create policy users_select_admin on public.users for select to authenticated
  using ((select app.is_admin()));

-- Members need their teachers' names on the course list.
create policy users_select_org_teachers on public.users for select to authenticated
  using (role = 'teacher' and org_id = (select app.jwt_org()));

create policy users_update_self on public.users for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- ---------- courses ----------
grant select, delete on public.courses to authenticated;
grant insert (id, org_id, teacher_id, title, created_at) on public.courses to authenticated;
grant update (title) on public.courses to authenticated;

create policy courses_select on public.courses for select to authenticated
  using ((select app.is_admin()) or org_id = (select app.jwt_org()));

create policy courses_insert on public.courses for insert to authenticated
  with check (
    (select app.is_admin())
    or ((select app.jwt_role()) = 'teacher' and teacher_id = (select auth.uid()) and org_id = (select app.jwt_org()))
  );

create policy courses_update_own on public.courses for update to authenticated
  using ((select app.is_admin()) or teacher_id = (select auth.uid()))
  with check ((select app.is_admin()) or teacher_id = (select auth.uid()));

create policy courses_delete_own on public.courses for delete to authenticated
  using ((select app.is_admin()) or teacher_id = (select auth.uid()));

-- sessions and registration_reports keep RLS on with no policies: server (service role) only.
