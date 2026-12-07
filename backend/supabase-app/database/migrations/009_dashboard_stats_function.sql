-- Database function: dashboard counters in one round trip (it was four separate count requests).
--
-- Students may only read their own users row (RLS), yet the dashboard shows how many students their
-- org has. A SECURITY DEFINER function solves this: it reads all rows but returns only aggregates,
-- scoped to the caller's org from the claims. It is the one controlled door through RLS, so it must
-- decide the scope itself and refuse callers without an identity.
--
-- Two separate queries instead of "(is_admin OR org_id = x)": a single OR-ed query cannot use the
-- org_id index efficiently (the same lesson as the MySQL stats query).

create or replace function public.dashboard_stats()
  returns table (students bigint, teachers bigint, courses bigint, orgs bigint)
  language plpgsql stable security definer set search_path = ''
as $$
declare
  my_org uuid := app.jwt_org();
begin
  if app.is_admin() then
    return query select
      (select count(*) from public.users u where u.role = 'student'),
      (select count(*) from public.users u where u.role = 'teacher'),
      (select count(*) from public.courses c),
      (select count(*) from public.orgs o);
  elsif my_org is not null then
    return query select
      (select count(*) from public.users u where u.org_id = my_org and u.role = 'student'),
      (select count(*) from public.users u where u.org_id = my_org and u.role = 'teacher'),
      (select count(*) from public.courses c where c.org_id = my_org),
      (select count(*) from public.orgs o);
  else
    raise exception 'dashboard_stats() needs a signed-in user' using errcode = '42501';
  end if;
end
$$;

-- Supabase grants EXECUTE on new public functions to anon and authenticated by default: lock it down.
revoke execute on function public.dashboard_stats() from public, anon;
grant execute on function public.dashboard_stats() to authenticated;
