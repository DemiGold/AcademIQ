-- student_course_stats() left out courses that the course list shows to admins.
-- The rule on `courses` lets an admin see every course, but this function only
-- counted courses open to all or matching the caller's faculty. Admins have no
-- faculty, so the student app showed them "0 questions" for the rest.
--
-- Same function as in production on 27 December 2026, plus the is_admin() check.
-- Undo: run it again without "is_admin() or".
create or replace function public.student_course_stats()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_faculty text;
  v_is_premium boolean;
  v_result jsonb;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;

  select faculty, coalesce(premium_expires_at > now(), false)
  into v_faculty, v_is_premium
  from profiles where id = v_uid;

  select coalesce(jsonb_agg(jsonb_build_object(
    'course_id', c.id,
    'total_questions', coalesce(q.total, 0),
    'available_questions', case when v_is_premium then coalesce(q.total, 0) else coalesce(q.free, 0) end
  )), '[]'::jsonb)
  into v_result
  from courses c
  left join (
    select course_id,
           count(*)::int as total,
           count(*) filter (where is_free)::int as free
    from questions
    where status = 'published'
    group by course_id
  ) q on q.course_id = c.id
  where c.is_active = true
    and (
      is_admin()
      or coalesce(array_length(c.target_faculties, 1), 0) = 0
      or v_faculty = any(c.target_faculties)
    );

  return v_result;
end $$;

revoke execute on function public.student_course_stats() from public, anon;
grant execute on function public.student_course_stats() to authenticated;
