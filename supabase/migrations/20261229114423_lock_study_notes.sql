-- AcademIQ 2.0, part 6. Apply only after both 2.0 apps are live.
-- Study notes can no longer be read from the table. Students use
-- get_topic_notes(), which checks premium. Admins use the functions below.
revoke select, insert, update on public.topics from authenticated;
grant select (id, course_id, name, created_at, position), insert (course_id, name, position, summary), update (name, position, summary) on public.topics to authenticated;
