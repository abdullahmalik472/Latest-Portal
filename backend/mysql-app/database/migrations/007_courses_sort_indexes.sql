-- Composite indexes for "courses of X, newest first".
--
-- Before: ix_courses_org (org_id) found an org's courses, then MySQL sorted all of them by created_at
-- (EXPLAIN ANALYZE: "Sort: c.created_at DESC", ~130 ms for an org with 7k courses).
-- After: (org_id, created_at) stores each org's courses already in date order, so MySQL reads the index
-- backwards and never sorts. Same for teacher_id ("My courses").
--
-- The old single-column indexes are now redundant: the new ones start with the same column, so they
-- serve plain "WHERE org_id = ?" lookups and the foreign keys too. Keeping both would only slow writes.
-- One ALTER statement = one atomic change (MySQL auto-commits DDL, so we never split it across files).
ALTER TABLE courses
  ADD INDEX ix_courses_org_created (org_id, created_at),
  ADD INDEX ix_courses_teacher_created (teacher_id, created_at),
  DROP INDEX ix_courses_org,
  DROP INDEX ix_courses_teacher;
