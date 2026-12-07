-- Same idea as mysql-app migration 008: "newest members of org X" reads (org_id, created_at) backwards and
-- stops after 20 rows, instead of scanning the users_created_idx over every user and filtering by org.
-- users_org_role_idx (org_id, role) stays: it answers the per-role member counts.
create index if not exists users_org_created_idx on public.users (org_id, created_at desc);
