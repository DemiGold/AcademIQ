-- AcademIQ 2.0, part 2: chapters, progress, quizzes built and marked by the
-- server, attempt history and revision.

create index idx_answers_question on public.exam_answers (question_id);
create index idx_attempts_course on public.exam_attempts (course_id);
create index idx_attempts_created on public.exam_attempts (created_at desc);
create index idx_tokens_used_by on public.tokens (used_by);

-- ---------- Questions that change --------------------------------------------
alter table public.questions add content_changed_at timestamptz;
create function public.mark_question_changed()
returns trigger language plpgsql set search_path = public as $$
begin
  if (new.question_text, new.options, new.correct_index) is distinct from (old.question_text, old.options, old.correct_index) then
    new.content_changed_at := now();
  end if;
  return new;
end $$;
create trigger questions_changed before update on public.questions for each row execute function public.mark_question_changed();

-- ---------- Tables -----------------------------------------------------------
-- What the server handed out. A quiz is marked against this list, so leaving
-- questions out of the answers cannot raise a score.
create table public.quiz_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  topic_id uuid references public.topics on delete set null,
  mode text not null check (mode in ('practice', 'chapter', 'revision', 'mock')),
  question_ids uuid[] not null,
  duration_seconds integer not null check (duration_seconds between 60 and 18000),
  started_at timestamptz not null default now()
);
create index on public.quiz_sessions (user_id, started_at desc);
create index on public.quiz_sessions (course_id);

alter table public.exam_attempts
  add topic_id uuid references public.topics on delete set null,
  add mode text check (mode in ('practice', 'chapter', 'revision', 'mock')),
  add seconds_taken integer check (seconds_taken >= 0);
create index on public.exam_attempts (topic_id);
alter table public.exam_answers
  add position smallint,
  add correct_index smallint; -- the right answer at the time

create table public.saved_questions (
  user_id uuid not null references public.profiles on delete cascade,
  question_id uuid not null references public.questions on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index on public.saved_questions (question_id);
create table public.topic_progress (
  user_id uuid not null references public.profiles on delete cascade,
  topic_id uuid not null references public.topics on delete cascade,
  last_opened_at timestamptz not null default now(),
  read_at timestamptz,
  primary key (user_id, topic_id)
);
create index on public.topic_progress (topic_id);
alter table public.quiz_sessions enable row level security;
alter table public.saved_questions enable row level security;
alter table public.topic_progress enable row level security;
revoke all on public.quiz_sessions, public.saved_questions, public.topic_progress from anon, authenticated;

-- ---------- Courses and chapters ---------------------------------------------
create function public.list_my_courses()
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_full boolean := has_full_access(); v_level int;
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  select current_level into v_level from profiles where id = auth.uid();
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', c.id, 'code', c.code, 'name', c.name, 'credit_units', c.credit_units,
      'mock_questions', c.mock_questions, 'mock_minutes', c.mock_minutes,
      'offerings', (select coalesce(jsonb_agg(jsonb_build_object('level', o.level, 'semester', o.semester) order by o.level, o.semester), '[]')
                    from course_offerings o where o.course_id = c.id and o.is_available),
      'total_questions', coalesce(q.total, 0),
      'available_questions', case when v_full then coalesce(q.total, 0) else coalesce(q.free, 0) end,
      'topics', t.n, 'topics_with_notes', t.notes, 'topics_read', t.done, 'last_opened_at', t.opened
    ) order by c.code), '[]')
    from courses c
    left join (select course_id, count(*)::int total, count(*) filter (where is_free)::int free
               from questions where status = 'published' group by course_id) q on q.course_id = c.id
    cross join lateral (
      select count(*)::int n, count(*) filter (where coalesce(trim(x.summary), '') <> '')::int notes,
             count(tp.read_at)::int done, max(tp.last_opened_at) opened
      from topics x left join topic_progress tp on tp.topic_id = x.id and tp.user_id = auth.uid()
      where x.course_id = c.id) t
    where c.is_active and can_access_course(c.id));
end $$;

create function public.list_course_topics(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v_full boolean := has_full_access();
begin
  if not can_access_course(p_course_id) then raise exception 'Course not found'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', t.id, 'name', t.name, 'position', t.position,
      'words', coalesce(array_length(regexp_split_to_array(nullif(trim(t.summary), ''), '\s+'), 1), 0),
      'total_questions', coalesce(q.total, 0),
      'available_questions', case when v_full then coalesce(q.total, 0) else coalesce(q.free, 0) end,
      'read_at', tp.read_at, 'last_opened_at', tp.last_opened_at) order by t.position, t.name), '[]')
    from topics t
    left join (select topic_id, count(*)::int total, count(*) filter (where is_free)::int free
               from questions where course_id = p_course_id and status = 'published' group by topic_id) q on q.topic_id = t.id
    left join topic_progress tp on tp.topic_id = t.id and tp.user_id = auth.uid()
    where t.course_id = p_course_id);
end $$;

create function public.get_topic_notes(p_topic_id uuid)
returns text language plpgsql security definer set search_path = public as $$
declare v_summary text; v_course uuid;
begin
  select summary, course_id into v_summary, v_course from topics where id = p_topic_id;
  if v_course is null or not can_access_course(v_course) then raise exception 'Chapter not found'; end if;
  if not has_full_access() then raise exception 'Study notes are for premium students'; end if;
  insert into topic_progress (user_id, topic_id) values (auth.uid(), p_topic_id)
  on conflict (user_id, topic_id) do update set last_opened_at = now();
  return v_summary;
end $$;

-- Takes a list so chapters marked in the old app's browser storage can be moved over.
create function public.mark_topics_read(p_topic_ids uuid[])
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if cardinality(p_topic_ids) > 500 then raise exception 'Too many chapters'; end if;
  insert into topic_progress (user_id, topic_id, read_at)
  select auth.uid(), t.id, now() from topics t where t.id = any (p_topic_ids) and can_access_course(t.course_id)
  on conflict (user_id, topic_id) do update set read_at = coalesce(topic_progress.read_at, now());
end $$;

-- ---------- Revision pool ----------------------------------------------------
-- Questions whose latest answer was wrong. If the answer key was corrected
-- after that, the question is left out until it is answered again.
create function public.my_mistakes()
returns table (question_id uuid, course_id uuid, topic_id uuid, selected_index int, answered_at timestamptz)
language sql stable security definer set search_path = public as $$
  select z.question_id, q.course_id, q.topic_id, z.selected_index, z.at
  from (select distinct on (ea.question_id) ea.question_id, ea.is_correct, ea.selected_index, ea.correct_index, a.created_at at
        from exam_answers ea join exam_attempts a on a.id = ea.attempt_id
        where a.user_id = auth.uid()
        order by ea.question_id, a.created_at desc) z
  join questions q on q.id = z.question_id
  where not z.is_correct and q.status = 'published'
    and coalesce(z.correct_index, q.correct_index) = q.correct_index;
$$;

-- ---------- Quizzes ----------------------------------------------------------
-- Picks the questions and returns them without the answers.
create function public.start_quiz(p_course_id uuid, p_topic_id uuid default null, p_count int default 10,
                                  p_mode text default 'practice', p_minutes int default null, p_source text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_full boolean := has_full_access();
  v_count int := case when coalesce(p_count, 0) <= 0 then 200 else least(p_count, 200) end;
  v_minutes int := p_minutes;
  v_ids uuid[];
  v_id uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if not can_access_course(p_course_id) then raise exception 'Course not found'; end if;
  if p_mode not in ('practice', 'chapter', 'revision', 'mock') then raise exception 'Unknown quiz type'; end if;
  if (p_mode = 'revision') <> (p_source is not null) or p_source not in ('mistakes', 'saved') then
    raise exception 'Unknown revision list';
  end if;
  if (select count(*) from quiz_sessions where user_id = v_uid and started_at > now() - interval '1 hour') >= 60 then
    raise exception 'You have started a lot of quizzes. Take a short break and try again.';
  end if;

  if p_mode = 'mock' then
    select mock_questions, mock_minutes into v_count, v_minutes from courses where id = p_course_id;
    if v_count is null or v_minutes is null then raise exception 'This course has no mock exam yet'; end if;
    p_topic_id := null;
  end if;

  select array_agg(id) into v_ids from (
    select q.id from questions q
    where q.course_id = p_course_id and q.status = 'published' and (q.is_free or v_full)
      and (p_topic_id is null or q.topic_id = p_topic_id)
      and (p_source is distinct from 'mistakes' or q.id in (select m.question_id from my_mistakes() m))
      and (p_source is distinct from 'saved' or q.id in (select s.question_id from saved_questions s where s.user_id = v_uid))
    order by random() limit v_count) x;
  if v_ids is null then raise exception 'There are no questions here for you yet'; end if;
  if p_mode = 'mock' and cardinality(v_ids) < v_count then
    raise exception 'This mock exam needs the full question bank';
  end if;

  v_minutes := least(greatest(coalesce(v_minutes, cardinality(v_ids)), 1), 300);
  insert into quiz_sessions (user_id, course_id, topic_id, mode, question_ids, duration_seconds)
  values (v_uid, p_course_id, p_topic_id, p_mode, v_ids, v_minutes * 60) returning id into v_id;

  return jsonb_build_object('quiz_id', v_id, 'duration_seconds', v_minutes * 60, 'questions', (
    select jsonb_agg(jsonb_build_object('id', q.id, 'question_text', q.question_text, 'options', q.options, 'topic_name', t.name) order by o.n)
    from unnest(v_ids) with ordinality o(id, n) join questions q on q.id = o.id left join topics t on t.id = q.topic_id));
end $$;

-- Marks a quiz. Sending the same quiz again returns the first result.
create function public.submit_quiz(p_quiz_id uuid, p_answers jsonb, p_seconds int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); s quiz_sessions; v_attempt uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  -- the lock makes a second send wait for the first, then find its result
  select * into s from quiz_sessions where id = p_quiz_id and user_id = v_uid for update;
  if not found then raise exception 'Quiz not found'; end if;
  select id into v_attempt from exam_attempts where client_uuid = p_quiz_id and user_id = v_uid;
  if found then return v_attempt; end if;
  if jsonb_typeof(p_answers) is distinct from 'object' or (select count(*) from jsonb_object_keys(p_answers)) > 200 then
    raise exception 'Invalid answers';
  end if;

  insert into exam_attempts (client_uuid, user_id, course_id, topic_id, mode, seconds_taken, score_percent, correct_count, total_questions)
  values (p_quiz_id, v_uid, s.course_id, s.topic_id, s.mode, least(greatest(p_seconds, 0), s.duration_seconds), 0, 0, 0)
  returning id into v_attempt;

  insert into exam_answers (attempt_id, question_id, position, selected_index, correct_index, is_correct)
  select v_attempt, q.id, o.n, x.pick, q.correct_index, coalesce(x.pick = q.correct_index, false)
  from unnest(s.question_ids) with ordinality o(id, n)
  join questions q on q.id = o.id
  cross join lateral (select (p_answers->>(q.id::text))::int pick) x;

  update exam_attempts a set total_questions = r.n, correct_count = r.ok, score_percent = round(100.0 * r.ok / r.n)
  from (select count(*)::int n, (count(*) filter (where is_correct))::int ok from exam_answers where attempt_id = v_attempt) r
  where a.id = v_attempt;
  return v_attempt;
end $$;

-- ---------- History ----------------------------------------------------------
create function public.list_my_attempts(p_course_id uuid default null, p_level int default null, p_semester int default null,
  p_since timestamptz default null, p_min int default null, p_max int default null, p_limit int default 20, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return (
    with items as (
      select a.id, a.course_id, a.topic_id, a.mode, a.created_at, a.total_questions, a.correct_count, a.score_percent, a.seconds_taken, true done
      from exam_attempts a where a.user_id = auth.uid()
      union all
      -- time ran out and nothing was ever sent
      select s.id, s.course_id, s.topic_id, s.mode, s.started_at, cardinality(s.question_ids), null, null, null, false
      from quiz_sessions s
      where s.user_id = auth.uid() and p_min is null and p_max is null
        and s.started_at > now() - interval '30 days' and s.started_at + make_interval(secs => s.duration_seconds) < now()
        and not exists (select 1 from exam_attempts a where a.client_uuid = s.id)
    ), hits as (
      select * from items i
      where (p_course_id is null or i.course_id = p_course_id) and (p_since is null or i.created_at >= p_since)
        and (p_min is null or i.score_percent >= p_min) and (p_max is null or i.score_percent <= p_max)
        and ((p_level is null and p_semester is null) or exists (
          select 1 from course_offerings o where o.course_id = i.course_id
            and (p_level is null or o.level = p_level) and (p_semester is null or o.semester = p_semester)))
    )
    select jsonb_build_object('total', (select count(*) from hits), 'rows', (
      select coalesce(jsonb_agg(r order by r.created_at desc), '[]') from (
        select h.*, c.code course_code, c.name course_name, t.name topic_name
        from hits h join courses c on c.id = h.course_id left join topics t on t.id = h.topic_id
        order by h.created_at desc limit least(greatest(p_limit, 1), 50) offset greatest(p_offset, 0)) r)));
end $$;

create function public.get_my_attempt(p_attempt_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare v jsonb;
begin
  select jsonb_build_object(
    'id', a.id, 'course_id', a.course_id, 'course_code', c.code, 'course_name', c.name,
    'topic_id', a.topic_id, 'topic_name', t.name, 'mode', a.mode, 'created_at', a.created_at,
    'total_questions', a.total_questions, 'correct_count', a.correct_count, 'score_percent', a.score_percent,
    'seconds_taken', a.seconds_taken,
    'previous_percent', (select b.score_percent from exam_attempts b
      where b.user_id = a.user_id and b.course_id = a.course_id and b.topic_id is not distinct from a.topic_id
        and b.created_at < a.created_at and b.mode is distinct from 'revision' and a.mode is distinct from 'revision'
      order by b.created_at desc limit 1),
    'questions', (select coalesce(jsonb_agg(jsonb_build_object(
        'id', q.id, 'question_text', q.question_text, 'options', q.options, 'explanation', q.explanation,
        'correct_index', q.correct_index, 'selected_index', ea.selected_index, 'is_correct', ea.is_correct,
        'topic_name', qt.name, 'updated', coalesce(q.content_changed_at > a.created_at, false),
        'saved', exists (select 1 from saved_questions s where s.user_id = a.user_id and s.question_id = q.id)
      ) order by ea.position, ea.id), '[]')
      from exam_answers ea join questions q on q.id = ea.question_id left join topics qt on qt.id = q.topic_id
      where ea.attempt_id = a.id))
  into v
  from exam_attempts a join courses c on c.id = a.course_id left join topics t on t.id = a.topic_id
  where a.id = p_attempt_id and a.user_id = auth.uid();
  if v is null then raise exception 'Attempt not found'; end if;
  return v;
end $$;

-- Averages use quizzes of five or more questions and leave out revision, which
-- only contains questions already missed.
create function public.my_practice_summary()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return jsonb_build_object(
    'courses', (
      select coalesce(jsonb_agg(x order by x.last_at desc nulls last, x.course_code), '[]') from (
        select c.id course_id, c.code course_code, c.name course_name, coalesce(a.n, 0) attempts, a.average, a.best, a.last_at,
               coalesce(m.n, 0) mistakes, coalesce(s.n, 0) saved
        from courses c
        left join (select course_id, count(*) filter (where mode is distinct from 'revision')::int n, max(created_at) last_at,
                     round(avg(score_percent) filter (where mode is distinct from 'revision' and total_questions >= 5))::int average,
                     max(score_percent) filter (where mode is distinct from 'revision' and total_questions >= 5) best
                   from exam_attempts where user_id = auth.uid() group by course_id) a on a.course_id = c.id
        left join (select course_id, count(*)::int n from my_mistakes() group by course_id) m on m.course_id = c.id
        left join (select q.course_id, count(*)::int n from saved_questions s join questions q on q.id = s.question_id
                   where s.user_id = auth.uid() group by q.course_id) s on s.course_id = c.id
        where a.n is not null or m.n is not null or s.n is not null) x),
    'weak_topics', (
      select coalesce(jsonb_agg(x order by x.percent), '[]') from (
        select t.id topic_id, t.name topic_name, c.id course_id, c.code course_code, count(*)::int answers,
               round(100.0 * count(*) filter (where ea.is_correct) / count(*))::int percent
        from exam_answers ea join exam_attempts a on a.id = ea.attempt_id join questions q on q.id = ea.question_id
        join topics t on t.id = q.topic_id join courses c on c.id = t.course_id
        where a.user_id = auth.uid() and can_access_course(c.id)
        group by t.id, c.id having count(*) >= 10 and count(*) filter (where ea.is_correct) * 2 < count(*)
        order by percent limit 5) x));
end $$;

create function public.list_revision_questions(p_source text, p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  if p_source not in ('mistakes', 'saved') then raise exception 'Unknown revision list'; end if;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'question_text', q.question_text, 'options', q.options, 'explanation', q.explanation,
      'correct_index', q.correct_index, 'selected_index', p.pick, 'is_correct', false, 'updated', false, 'topic_name', t.name,
      'saved', exists (select 1 from saved_questions s where s.user_id = auth.uid() and s.question_id = q.id)) order by p.at desc), '[]')
    from (select question_id, selected_index pick, answered_at at from my_mistakes() where p_source = 'mistakes'
          union all
          select question_id, null, created_at from saved_questions where p_source = 'saved' and user_id = auth.uid()) p
    join questions q on q.id = p.question_id left join topics t on t.id = q.topic_id
    where q.course_id = p_course_id);
end $$;

-- True when this student has been given the question, now or before.
create function public.has_seen_question(p_question_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from exam_answers ea join exam_attempts a on a.id = ea.attempt_id
                 where ea.question_id = p_question_id and a.user_id = auth.uid())
      or exists (select 1 from quiz_sessions s where s.user_id = auth.uid() and p_question_id = any (s.question_ids));
$$;

create function public.set_question_saved(p_question_id uuid, p_saved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not p_saved then
    delete from saved_questions where user_id = auth.uid() and question_id = p_question_id;
    return;
  end if;
  if not has_seen_question(p_question_id) then raise exception 'Question not found'; end if;
  if (select count(*) from saved_questions where user_id = auth.uid()) >= 1000 then
    raise exception 'You can save up to 1,000 questions';
  end if;
  insert into saved_questions (user_id, question_id) values (auth.uid(), p_question_id) on conflict do nothing;
end $$;

-- ---------- Functions used by the previous app version -----------------------
-- Installed copies may run for a while. They keep working, with the same rules.
create or replace function public.get_questions_for_course(p_course_id uuid, p_topic_id uuid default null)
returns table (id uuid, course_id uuid, topic_id uuid, question_text text, options jsonb, correct_index integer, explanation text, topics jsonb)
language sql stable security definer set search_path = public as $$
  select q.id, q.course_id, q.topic_id, q.question_text, q.options, q.correct_index, q.explanation, jsonb_build_object('name', t.name)
  from questions q left join topics t on t.id = q.topic_id
  where q.course_id = p_course_id and q.status = 'published' and can_access_course(p_course_id)
    and (p_topic_id is null or q.topic_id = p_topic_id) and (q.is_free or has_full_access())
  order by q.created_at, q.id;
$$;

create or replace function public.student_course_stats()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'Not signed in'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('course_id', c->'id',
            'total_questions', c->'total_questions', 'available_questions', c->'available_questions')), '[]')
          from jsonb_array_elements(list_my_courses()) c);
end $$;

-- Now refuses questions the student could not have been given. A day's grace
-- covers premium that ended during a quiz.
create or replace function public.submit_attempt(p_client_uuid uuid, p_course_id uuid, p_answers jsonb)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid(); v_attempt uuid; v_total int; v_correct int; v_full boolean;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) > 200 then
    raise exception 'Invalid or oversized answers payload';
  end if;
  select id into v_attempt from exam_attempts where client_uuid = p_client_uuid and user_id = v_uid;
  if found then return v_attempt; end if;
  select role = 'super_admin' or coalesce(premium_expires_at > now() - interval '1 day', false) into v_full from profiles where id = v_uid;

  insert into exam_attempts (client_uuid, user_id, course_id, score_percent, correct_count, total_questions)
  values (p_client_uuid, v_uid, p_course_id, 0, 0, 0) returning id into v_attempt;
  insert into exam_answers (attempt_id, question_id, position, selected_index, correct_index, is_correct)
  select v_attempt, q.id, x.n, (x.v->>'selected_index')::int, q.correct_index, coalesce(q.correct_index = (x.v->>'selected_index')::int, false)
  from jsonb_array_elements(p_answers) with ordinality x(v, n)
  join questions q on q.id = (x.v->>'question_id')::uuid
  where q.course_id = p_course_id and q.status = 'published' and (q.is_free or v_full)
  on conflict (attempt_id, question_id) do nothing;

  select count(*), count(*) filter (where is_correct) into v_total, v_correct from exam_answers where attempt_id = v_attempt;
  if v_total = 0 then raise exception 'No valid answers submitted'; end if;
  update exam_attempts set total_questions = v_total, correct_count = v_correct, score_percent = round(100.0 * v_correct / v_total) where id = v_attempt;
  return v_attempt;
end $$;

create or replace function public.update_student_id(p_new_id text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_new_id !~ '^\d{9}$' then raise exception 'You can only update to a 9-digit Matric Number.'; end if;
  if exists (select 1 from profiles where id = auth.uid() and student_id ~ '^\d{9}$') then
    raise exception 'Your Student ID is already a Matric Number and cannot be changed.';
  end if;
  update profiles set student_id = p_new_id where id = auth.uid();
  if not found then raise exception 'Profile not found'; end if;
end $$;

revoke execute on function public.get_questions_for_course(uuid, uuid), public.update_student_id(text) from public, anon;
grant execute on function public.list_my_courses(), public.list_course_topics(uuid), public.get_topic_notes(uuid),
  public.mark_topics_read(uuid[]), public.start_quiz(uuid, uuid, int, text, int, text), public.submit_quiz(uuid, jsonb, int),
  public.list_my_attempts(uuid, int, int, timestamptz, int, int, int, int), public.get_my_attempt(uuid),
  public.my_practice_summary(), public.list_revision_questions(text, uuid), public.set_question_saved(uuid, boolean) to authenticated;
