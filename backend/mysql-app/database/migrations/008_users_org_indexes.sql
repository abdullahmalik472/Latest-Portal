-- Composite indexes for listing users of an organization.
--
-- (org_id, role, created_at): "students of org X, newest first, LIMIT 1000" (admin users page) reads
--   exactly the matching rows in order. Before, MySQL walked ix_users_created backwards over the whole
--   table filtering by org and role (EXPLAIN: "Index scan on u using ix_users_created (reverse)").
--   It is also COVERING for "count users per org and role" (dashboard counters), so those counts
--   never touch the table rows.
-- (org_id, created_at): "latest members of org X" (admin org overview) regardless of role.
-- ix_users_org_role (org_id, role) is a leftmost prefix of the first one, so it goes.
ALTER TABLE users
  ADD INDEX ix_users_org_role_created (org_id, role, created_at),
  ADD INDEX ix_users_org_created (org_id, created_at),
  DROP INDEX ix_users_org_role;
