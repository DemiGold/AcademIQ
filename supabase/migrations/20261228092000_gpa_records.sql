-- AcademIQ 2.0, part 3: academic records typed in by students.
-- Private to the student. Admins have no access, by policy or by function.
-- GPA is never stored: the app works it out from these rows.

create table public.student_semesters (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  session_start smallint not null check (session_start between 2000 and 2100),
  level smallint not null references public.academic_levels,
  semester smallint not null check (semester in (1, 2)),
  updated_at timestamptz not null default now(),
  unique (user_id, session_start, level, semester),
  unique (id, user_id)
);
create table public.student_course_results (
  id uuid primary key default gen_random_uuid(),
  semester_id uuid not null,
  user_id uuid not null,
  position smallint not null,
  course_id uuid references public.courses on delete set null,
  course_code text not null check (length(course_code) between 2 and 15),
  course_title text check (length(course_title) <= 150),
  units smallint not null check (units between 0 and 12),
  grade text check (grade in ('A', 'B', 'C', 'D', 'E', 'F')), -- empty means not graded yet
  counts boolean not null default true,                       -- false leaves it out of GPA and CGPA
  unique (semester_id, course_code),
  foreign key (semester_id, user_id) references public.student_semesters (id, user_id) on delete cascade
);
create index on public.student_course_results (user_id);
create index on public.student_course_results (course_id);

alter table public.student_semesters enable row level security;
alter table public.student_course_results enable row level security;
revoke all on public.student_semesters, public.student_course_results from anon, authenticated;
grant select, delete on public.student_semesters to authenticated;
grant select on public.student_course_results to authenticated;
create policy own_semesters_read on public.student_semesters for select to authenticated using (user_id = (select auth.uid()));
create policy own_semesters_delete on public.student_semesters for delete to authenticated using (user_id = (select auth.uid()));
create policy own_results_read on public.student_course_results for select to authenticated using (user_id = (select auth.uid()));

-- Saves a whole semester or nothing. One record per session, level and semester:
-- saving again replaces its courses. p_id is set when editing, and lets the
-- session, level or semester itself be corrected. p_seen is the updated_at the
-- student was looking at, so a change made on another device is not lost.
create function public.save_semester(p_session_start int, p_level int, p_semester int, p_courses jsonb,
                                     p_id uuid default null, p_seen timestamptz default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_id uuid; v_at timestamptz;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(p_courses) is distinct from 'array' or jsonb_array_length(p_courses) not between 1 and 30 then
    raise exception 'Add between 1 and 30 courses';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('semester:' || v_uid, 0));

  select id, updated_at into v_id, v_at from student_semesters
  where user_id = v_uid and (id = p_id or (p_id is null and session_start = p_session_start and level = p_level and semester = p_semester));
  if p_id is not null and v_id is null then raise exception 'Record not found'; end if;
  if p_seen is not null and v_at is distinct from p_seen then
    raise exception 'This record was changed on another device. Reload it before saving.';
  end if;

  if v_id is null then
    if (select count(*) from student_semesters where user_id = v_uid) >= 30 then raise exception 'You can save up to 30 semesters'; end if;
    insert into student_semesters (user_id, session_start, level, semester)
    values (v_uid, p_session_start, p_level, p_semester) returning id into v_id;
  else
    begin
      update student_semesters set session_start = p_session_start, level = p_level, semester = p_semester, updated_at = clock_timestamp() where id = v_id;
    exception when unique_violation then
      raise exception 'You already have a record for that session, level and semester';
    end;
  end if;

  delete from student_course_results where semester_id = v_id;
  begin
    insert into student_course_results (semester_id, user_id, position, course_id, course_code, course_title, units, grade, counts)
    select v_id, v_uid, x.n, (select c.id from courses c where c.id = (x.v->>'course_id')::uuid),
           upper(regexp_replace(trim(x.v->>'course_code'), '\s+', ' ', 'g')), nullif(trim(x.v->>'course_title'), ''),
           (x.v->>'units')::smallint, nullif(x.v->>'grade', ''), coalesce((x.v->>'counts')::boolean, true)
    from jsonb_array_elements(p_courses) with ordinality x(v, n);
  exception when unique_violation then
    raise exception 'The same course appears twice in this semester';
  end;
  return v_id;
end $$;
grant execute on function public.save_semester(int, int, int, jsonb, uuid, timestamptz) to authenticated;
