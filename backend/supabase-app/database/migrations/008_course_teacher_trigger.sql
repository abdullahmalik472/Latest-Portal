-- Trigger: a course's teacher must be a teacher of the course's organization.
--
-- A CHECK constraint cannot look at another table, so this rule needs a trigger. It used to live only
-- in services/portal.js; here the database guarantees it for every writer (API, SQL editor, scripts).
--
-- SECURITY DEFINER: the trigger runs with the function owner's rights, so it can see the teacher's row
-- even when the caller's RLS policies would hide it. search_path = '' stops a caller from planting
-- look-alike tables/functions; every name below is schema-qualified.

create or replace function app.check_course_teacher() returns trigger
  language plpgsql security definer set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.users u
     where u.id = new.teacher_id and u.org_id = new.org_id and u.role = 'teacher'
  ) then
    -- Custom SQLSTATE so the API can map it to a 400 (src/db/pg.ts).
    raise exception 'Teacher % is not a teacher in organization %', new.teacher_id, new.org_id
      using errcode = 'OP001';
  end if;
  return new;
end
$$;

revoke execute on function app.check_course_teacher() from public;

create trigger courses_teacher_in_org
  before insert or update of org_id, teacher_id on public.courses
  for each row execute function app.check_course_teacher();
