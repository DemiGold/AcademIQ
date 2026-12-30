-- Options are shuffled for every quiz, and chapters no longer carry a number in
-- their name.

-- ---------- Shuffled options -------------------------------------------------
-- One entry per question: '2031' means the option shown first is the one stored
-- third. Null for quizzes started before this, which were shown as stored.
-- exam_answers keeps stored positions, so admin pages and revision don't change.
alter table public.quiz_sessions add option_orders text[];

-- "All of the above" stays last. Questions that name an option by its letter
-- ("A and B", or "Option A" in the explanation) are not shuffled.
create function public.option_order(p_options jsonb, p_explanation text)
returns text language sql volatile set search_path = public as $$
  select case
    when p_explanation ~ '\y[Oo]ptions? \(?[A-D]\y'
      or exists (select 1 from jsonb_array_elements_text(p_options) v
                 where v ~ '^\s*(([Bb]oth|[Oo]nly|[Ee]ither|[Nn]either|[Oo]ptions?) )?\(?[A-D]\)?(\s*(,|and|&|or|nor|only)\s*(\(?[A-D]\)?)?)+\s*\.?\s*$')
    then '0123'
    else (select string_agg((n - 1)::text, '' order by v ~* '\yof (the )?above\y|^\s*(all|none) of these', random())
          from jsonb_array_elements_text(p_options) with ordinality x(v, n)) end;
$$;

create function public.reorder_options(p_options jsonb, p_order text)
returns jsonb language sql immutable set search_path = public as $$
  select case when p_order is null then p_options
    else (select jsonb_agg(p_options->(d::int) order by n) from regexp_split_to_table(p_order, '') with ordinality x(d, n)) end;
$$;

-- Where a stored option was shown.
create function public.shown_index(p_index int, p_order text)
returns int language sql immutable set search_path = public as $$
  select case when p_order is null then p_index else strpos(p_order, p_index::text) - 1 end;
$$;

revoke execute on function public.option_order(jsonb, text), public.reorder_options(jsonb, text), public.shown_index(int, text) from public, anon, authenticated;

create or replace function public.start_quiz(p_course_id uuid, p_topic_id uuid default null, p_count int default 10,
                                  p_mode text default 'practice', p_minutes int default null, p_source text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_full boolean := has_full_access();
  v_count int := case when coalesce(p_count, 0) <= 0 then 200 else least(p_count, 200) end;
  v_minutes int := p_minutes;
  v_ids uuid[];
  v_orders text[];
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
  select array_agg(option_order(q.options, q.explanation) order by o.n) into v_orders
  from unnest(v_ids) with ordinality o(id, n) left join questions q on q.id = o.id;
  insert into quiz_sessions (user_id, course_id, topic_id, mode, question_ids, option_orders, duration_seconds)
  values (v_uid, p_course_id, p_topic_id, p_mode, v_ids, v_orders, v_minutes * 60) returning id into v_id;

  return jsonb_build_object('quiz_id', v_id, 'duration_seconds', v_minutes * 60, 'questions', (
    select jsonb_agg(jsonb_build_object('id', q.id, 'question_text', q.question_text, 'options', reorder_options(q.options, o.ord), 'topic_name', t.name) order by o.n)
    from unnest(v_ids, v_orders) with ordinality o(id, ord, n) join questions q on q.id = o.id left join topics t on t.id = q.topic_id));
end $$;

create or replace function public.submit_quiz(p_quiz_id uuid, p_answers jsonb, p_seconds int default null)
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
  from unnest(s.question_ids, s.option_orders) with ordinality o(id, ord, n)
  join questions q on q.id = o.id
  cross join lateral (select (p_answers->>(q.id::text))::int shown) p
  -- back to the position the option has in the question bank
  cross join lateral (select case when o.ord is null then p.shown else substr(o.ord, p.shown + 1, 1)::int end pick) x;

  update exam_attempts a set total_questions = r.n, correct_count = r.ok, score_percent = round(100.0 * r.ok / r.n)
  from (select count(*)::int n, (count(*) filter (where is_correct))::int ok from exam_answers where attempt_id = v_attempt) r
  where a.id = v_attempt;
  return v_attempt;
end $$;

create or replace function public.get_my_attempt(p_attempt_id uuid)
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
        'id', q.id, 'question_text', q.question_text, 'options', reorder_options(q.options, o.ord), 'explanation', q.explanation,
        'correct_index', shown_index(q.correct_index, o.ord), 'selected_index', shown_index(ea.selected_index, o.ord), 'is_correct', ea.is_correct,
        'topic_name', qt.name, 'updated', coalesce(q.content_changed_at > a.created_at, false),
        'saved', exists (select 1 from saved_questions s where s.user_id = a.user_id and s.question_id = q.id)
      ) order by ea.position, ea.id), '[]')
      from exam_answers ea join questions q on q.id = ea.question_id left join topics qt on qt.id = q.topic_id
      left join lateral (select u.ord from quiz_sessions s cross join unnest(s.question_ids, s.option_orders) u(id, ord)
                         where s.id = a.client_uuid and u.id = q.id limit 1) o on true
      where ea.attempt_id = a.id))
  into v
  from exam_attempts a join courses c on c.id = a.course_id left join topics t on t.id = a.topic_id
  where a.id = p_attempt_id and a.user_id = auth.uid();
  if v is null then raise exception 'Attempt not found'; end if;
  return v;
end $$;

-- ---------- Chapter names ----------------------------------------------------
-- The order is topics.position. A number typed or pasted in front is dropped,
-- but "3.5 GHz" and "2D shapes" are left alone.
create function public.clean_topic_name()
returns trigger language plpgsql set search_path = public as $$
begin
  new.name := trim(regexp_replace(trim(new.name), '^\d{1,3}[.)]\s*(?=\D)', ''));
  return new;
end $$;
create trigger topics_clean_name before insert or update of name on public.topics for each row execute function public.clean_topic_name();
update public.topics set name = name where name ~ '^\s*\d{1,3}[.)]';
