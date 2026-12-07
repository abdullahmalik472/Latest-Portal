-- Admins list every course, newest first, a page at a time (no org filter).
-- Without this index MySQL reads all courses and sorts them to find the newest 100 (~135 ms at 50k courses).
-- With it, the newest rows are simply the end of the index: read it backwards, stop after one page.
-- (The org/teacher composite indexes from 007 cannot help here: created_at is their second column.)
ALTER TABLE courses ADD INDEX ix_courses_created (created_at);
