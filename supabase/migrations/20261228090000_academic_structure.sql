-- AcademIQ 2.0, part 1: levels, sessions, course placement, and who sees what.
-- Adds only. Nothing existing is removed or renamed.

-- ---------- Who is asking ----------------------------------------------------
-- An admin who has set up a second factor must have used it in this login.
-- Admins without one are not affected, so nobody is locked out by this change.
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin')
     and (coalesce(auth.jwt()->>'aal', 'aal1') = 'aal2'
          or not exists (select 1 from auth.mfa_factors
                         where user_id = auth.uid() and status = 'verified'));
$$;

-- The role alone, for reading course content in the student app.
create function public.is_staff()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin');
$$;

create function public.has_full_access()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid()
                 and (role = 'super_admin' or premium_expires_at > now()));
$$;

-- ---------- Levels and terms -------------------------------------------------
create table public.academic_levels (
  level smallint primary key check (level between 100 and 900 and level % 100 = 0),
  is_active boolean not null default false
);
insert into public.academic_levels values (100, true), (200, true), (300, false), (400, false), (500, false);

create table public.academic_terms (
  id uuid primary key default gen_random_uuid(),
  session_start smallint not null check (session_start between 2000 and 2100), -- 2026 means 2026/2027
  semester smallint not null check (semester in (1, 2)),
  starts_on date,
  ends_on date,
  is_active boolean not null default false,
  unique (session_start, semester),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create unique index one_active_term on public.academic_terms (is_active) where is_active;
-- A starting point only. Admins change the active term in the admin app.
insert into public.academic_terms (session_start, semester, is_active) values (2026, 1, true), (2026, 2, false);

-- ---------- Courses ----------------------------------------------------------
alter table public.courses
  add credit_units smallint check (credit_units between 0 and 12),
  add mock_questions smallint check (mock_questions between 1 and 200),
  add mock_minutes smallint check (mock_minutes between 1 and 300);

-- One row per place a course is offered, so a carry-over course can be opened
-- to another level without copying it.
create table public.course_offerings (
  course_id uuid not null references public.courses on delete cascade,
  level smallint not null references public.academic_levels,
  semester smallint not null check (semester in (1, 2)),
  is_available boolean not null default true,
  primary key (course_id, level, semester)
);

-- Place today's courses. Every one has a 100-level code, and every question in
-- them is tagged "1st" semester. Anything else is left for an admin to place.
insert into public.course_offerings (course_id, level, semester)
select c.id, 100, 1 from public.courses c
where c.code ~ '^[A-Z]+1\d\d$'
  and not exists (select 1 from public.questions q where q.course_id = c.id and q.semester is distinct from '1st');

alter table public.topics add position integer;
update public.topics t set position = o.n
from (select id, row_number() over (partition by course_id order by name) n from public.topics) o
where o.id = t.id;
alter table public.topics alter position set not null;

create function public.set_topic_position()
returns trigger language plpgsql set search_path = public as $$
begin
  if new.position is null then
    select coalesce(max(position), 0) + 1 into new.position from topics where course_id = new.course_id;
  end if;
  return new;
end $$;
create trigger topics_position before insert on public.topics for each row execute function public.set_topic_position();

create unique index topics_unique_name on public.topics (course_id, lower(trim(name)));

-- ---------- Students ---------------------------------------------------------
alter table public.profiles
  add current_level smallint references public.academic_levels,
  add level_confirmed_session smallint;
update public.profiles set current_level = substr(academic_year, 6)::int * 100 where academic_year ~ '^Year [1-5]$';

-- Accepts the new "level" and the old "Year 1" from apps not yet updated.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  m jsonb := new.raw_user_meta_data;
  v_level smallint;
begin
  select l.level into v_level from academic_levels l
  where l.level::text = coalesce(m->>'level', (substring(m->>'academic_year' from '^Year ([1-9])$')::int * 100)::text);

  insert into profiles (id, username, full_name, phone, dob, student_id, faculty, department,
                        academic_year, current_level, level_confirmed_session)
  values (new.id,
          split_part(new.email, '@', 1) || '_' || substr(new.id::text, 1, 4),
          m->>'full_name', m->>'phone', nullif(m->>'dob', '')::date, m->>'student_id',
          m->>'faculty', m->>'department',
          coalesce(m->>'academic_year', 'Year ' || v_level / 100), v_level,
          case when v_level is not null then (select session_start from academic_terms where is_active) end);
  return new;
end $$;

create function public.set_my_level(p_level int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from academic_levels where level = p_level and is_active) then
    raise exception 'That level is not available yet';
  end if;
  update profiles set current_level = p_level, academic_year = 'Year ' || p_level / 100,
    level_confirmed_session = (select session_start from academic_terms where is_active)
  where id = auth.uid();
end $$;

-- ---------- What a person may open -------------------------------------------
-- Active, open to their faculty, and offered at their level. A student whose
-- level is unknown or not active yet keeps what they had: every offered course.
create function public.can_access_course(p_course_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select is_staff() or exists (
    select 1 from courses c join profiles p on p.id = auth.uid()
    where c.id = p_course_id and c.is_active
      and (coalesce(cardinality(c.target_faculties), 0) = 0 or p.faculty = any (c.target_faculties))
      and exists (
        select 1 from course_offerings o
        where o.course_id = c.id and o.is_available
          and (o.level = p.current_level
               or not exists (select 1 from academic_levels l where l.level = p.current_level and l.is_active))));
$$;

alter table public.academic_levels enable row level security;
alter table public.academic_terms enable row level security;
alter table public.course_offerings enable row level security;
revoke all on public.academic_levels, public.academic_terms, public.course_offerings from anon, authenticated;
grant select, insert, update, delete on public.academic_levels, public.academic_terms, public.course_offerings to authenticated;
create policy levels_read on public.academic_levels for select to authenticated using (true);
create policy levels_admin on public.academic_levels for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy terms_read on public.academic_terms for select to authenticated using (true);
create policy terms_admin on public.academic_terms for all to authenticated using ((select is_admin())) with check ((select is_admin()));
create policy offerings_read on public.course_offerings for select to authenticated using (can_access_course(course_id));
create policy offerings_admin on public.course_offerings for all to authenticated using ((select is_admin())) with check ((select is_admin()));

drop policy courses_select on public.courses;
create policy courses_select on public.courses for select to authenticated using (can_access_course(id));
drop policy topics_select on public.topics;
create policy topics_select on public.topics for select to authenticated using (can_access_course(course_id));

-- Needed before login, to offer the right levels at registration.
create function public.get_academic_setup()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'levels', (select coalesce(jsonb_agg(level order by level), '[]') from academic_levels where is_active),
    'active', (select jsonb_build_object('session_start', session_start, 'semester', semester,
                                         'starts_on', starts_on, 'ends_on', ends_on)
               from academic_terms where is_active),
    'sessions', (select coalesce(jsonb_agg(distinct session_start), '[]') from academic_terms));
$$;

create function public.admin_activate_term(p_term_id uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if not exists (select 1 from academic_terms where id = p_term_id) then raise exception 'Semester not found'; end if;
  update academic_terms set is_active = false where is_active and id <> p_term_id;
  update academic_terms set is_active = true where id = p_term_id;
end $$;

create function public.admin_reorder_topics(p_course_id uuid, p_topic_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if (select count(*) from topics where course_id = p_course_id) <> cardinality(p_topic_ids)
     or (select count(*) from topics where course_id = p_course_id and id = any (p_topic_ids)) <> cardinality(p_topic_ids) then
    raise exception 'The topic list has changed. Reload and try again.';
  end if;
  update topics t set position = o.n from unnest(p_topic_ids) with ordinality o(id, n) where t.id = o.id;
end $$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin(), public.is_staff(), public.has_full_access(), public.can_access_course(uuid),
  public.set_my_level(int), public.admin_activate_term(uuid), public.admin_reorder_topics(uuid, uuid[]) to authenticated;
grant execute on function public.get_academic_setup() to anon, authenticated;
