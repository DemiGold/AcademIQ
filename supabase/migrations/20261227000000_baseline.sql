-- Baseline: the production schema as it was on 27 December 2026, read from the
-- live database. Production already has all of this, so never run it there.
-- It exists so a new local or staging database can be built from nothing.
-- student_course_stats() is created by the next migration.

alter default privileges for role postgres revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;
create table public.profiles (
  id uuid not null,
  username text,
  full_name text,
  phone text,
  dob date,
  student_id text,
  department text,
  academic_year text,
  role text default 'student'::text not null,
  premium_expires_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now(),
  faculty text,
  constraint profiles_pkey PRIMARY KEY (id),
  constraint profiles_username_key UNIQUE (username),
  constraint unique_student_id UNIQUE (student_id),
  constraint profiles_faculty_check CHECK ((faculty = ANY (ARRAY['Science'::text, 'Management Sciences'::text, 'Engineering'::text]))),
  constraint profiles_role_check CHECK ((role = ANY (ARRAY['student'::text, 'super_admin'::text]))),
  constraint profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (username, full_name, phone, dob, student_id, department, academic_year) on public.profiles to authenticated;
create table public.courses (
  id uuid default gen_random_uuid() not null,
  code text not null,
  name text not null,
  is_active boolean default true,
  created_at timestamp with time zone default now(),
  target_faculties text[] default '{}'::text[],
  constraint courses_pkey PRIMARY KEY (id),
  constraint courses_code_key UNIQUE (code)
);
alter table public.courses enable row level security;
revoke all on public.courses from anon, authenticated;
grant insert, select, update, delete, truncate, references, trigger on public.courses to anon;
grant insert, select, update, delete, truncate, references, trigger on public.courses to authenticated;
create table public.topics (
  id uuid default gen_random_uuid() not null,
  course_id uuid not null,
  name text not null,
  created_at timestamp with time zone default now(),
  summary text,
  constraint topics_pkey PRIMARY KEY (id),
  constraint topics_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE
);
CREATE INDEX idx_topics_course ON public.topics USING btree (course_id);
alter table public.topics enable row level security;
revoke all on public.topics from anon, authenticated;
grant insert, select, update, delete, truncate, references, trigger on public.topics to anon;
grant insert, select, update, delete, truncate, references, trigger on public.topics to authenticated;
create table public.questions (
  id uuid default gen_random_uuid() not null,
  course_id uuid not null,
  topic_id uuid,
  question_text text not null,
  options jsonb not null,
  correct_index integer not null,
  explanation text,
  academic_session text,
  semester text,
  institution text,
  status text default 'draft'::text not null,
  is_free boolean default false not null,
  created_at timestamp with time zone default now(),
  constraint questions_pkey PRIMARY KEY (id),
  constraint questions_correct_index_check CHECK (((correct_index >= 0) AND (correct_index <= 3))),
  constraint questions_options_check CHECK (((jsonb_typeof(options) = 'array'::text) AND (jsonb_array_length(options) = 4))),
  constraint questions_status_check CHECK ((status = ANY (ARRAY['draft'::text, 'published'::text]))),
  constraint questions_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
  constraint questions_topic_id_fkey FOREIGN KEY (topic_id) REFERENCES topics(id) ON DELETE SET NULL
);
CREATE INDEX idx_questions_course_status ON public.questions USING btree (course_id, status);
CREATE INDEX idx_questions_topic ON public.questions USING btree (topic_id);
alter table public.questions enable row level security;
revoke all on public.questions from anon, authenticated;
grant insert, select, update, delete, truncate, references, trigger on public.questions to anon;
grant insert, select, update, delete, truncate, references, trigger on public.questions to authenticated;
create table public.tokens (
  id uuid default gen_random_uuid() not null,
  token_code text not null,
  is_used boolean default false not null,
  used_by uuid,
  used_at timestamp with time zone,
  created_at timestamp with time zone default now(),
  price_naira integer default 2000 not null,
  constraint tokens_pkey PRIMARY KEY (id),
  constraint tokens_token_code_key UNIQUE (token_code),
  constraint tokens_used_by_fkey FOREIGN KEY (used_by) REFERENCES profiles(id)
);
alter table public.tokens enable row level security;
revoke all on public.tokens from anon, authenticated;
create table public.token_attempts (
  id bigint generated always as identity not null,
  user_id uuid not null,
  success boolean not null,
  created_at timestamp with time zone default now(),
  constraint token_attempts_pkey PRIMARY KEY (id),
  constraint token_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX idx_token_attempts_user_time ON public.token_attempts USING btree (user_id, created_at);
alter table public.token_attempts enable row level security;
revoke all on public.token_attempts from anon, authenticated;
create table public.exam_attempts (
  id uuid default gen_random_uuid() not null,
  client_uuid uuid not null,
  user_id uuid not null,
  course_id uuid not null,
  score_percent integer not null,
  correct_count integer not null,
  total_questions integer not null,
  created_at timestamp with time zone default now(),
  constraint exam_attempts_pkey PRIMARY KEY (id),
  constraint exam_attempts_client_uuid_key UNIQUE (client_uuid),
  constraint exam_attempts_course_id_fkey FOREIGN KEY (course_id) REFERENCES courses(id),
  constraint exam_attempts_user_id_fkey FOREIGN KEY (user_id) REFERENCES profiles(id) ON DELETE CASCADE
);
CREATE INDEX idx_attempts_user ON public.exam_attempts USING btree (user_id, created_at DESC);
alter table public.exam_attempts enable row level security;
revoke all on public.exam_attempts from anon, authenticated;
grant select, truncate, references, trigger on public.exam_attempts to anon;
grant select, truncate, references, trigger on public.exam_attempts to authenticated;
create table public.exam_answers (
  id uuid default gen_random_uuid() not null,
  attempt_id uuid not null,
  question_id uuid not null,
  selected_index integer,
  is_correct boolean default false not null,
  created_at timestamp with time zone default now(),
  constraint exam_answers_pkey PRIMARY KEY (id),
  constraint exam_answers_attempt_id_question_id_key UNIQUE (attempt_id, question_id),
  constraint exam_answers_selected_index_check CHECK (((selected_index >= 0) AND (selected_index <= 3))),
  constraint exam_answers_attempt_id_fkey FOREIGN KEY (attempt_id) REFERENCES exam_attempts(id) ON DELETE CASCADE,
  constraint exam_answers_question_id_fkey FOREIGN KEY (question_id) REFERENCES questions(id)
);
CREATE INDEX idx_answers_attempt ON public.exam_answers USING btree (attempt_id);
alter table public.exam_answers enable row level security;
revoke all on public.exam_answers from anon, authenticated;
grant select, truncate, references, trigger on public.exam_answers to anon;
grant select, truncate, references, trigger on public.exam_answers to authenticated;

CREATE OR REPLACE FUNCTION public.admin_attempt_detail(p_attempt_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_result jsonb;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select jsonb_build_object(
    'attempt', jsonb_build_object(
      'id', a.id,
      'score_percent', a.score_percent,
      'correct_count', a.correct_count,
      'total_questions', a.total_questions,
      'created_at', a.created_at,
      'course_code', c.code,
      'course_name', c.name,
      'username', p.username,
      'full_name', p.full_name
    ),
    'answers', coalesce(
      (select jsonb_agg(jsonb_build_object(
        'id', ea.id,
        'selected_index', ea.selected_index,
        'is_correct', ea.is_correct,
        'question_text', q.question_text,
        'options', q.options,
        'correct_index', q.correct_index,
        'explanation', q.explanation
      ) order by ea.created_at)
      from exam_answers ea
      join questions q on q.id = ea.question_id
      where ea.attempt_id = a.id),
      '[]'::jsonb
    )
  )
  into v_result
  from exam_attempts a
  join profiles p on p.id = a.user_id
  join courses c on c.id = a.course_id
  where a.id = p_attempt_id;

  return v_result;
end $function$;
revoke execute on function public.admin_attempt_detail(uuid) from public, anon, authenticated;
grant execute on function public.admin_attempt_detail(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_attempt_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total int;
  v_avg numeric;
  v_pass int;
  v_unique_users int;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select count(*),
         coalesce(round(avg(score_percent), 1), 0),
         count(*) filter (where score_percent >= 50),
         count(distinct user_id)
  into v_total, v_avg, v_pass, v_unique_users
  from exam_attempts;

  return jsonb_build_object(
    'total_attempts', v_total,
    'average_score', v_avg,
    'pass_count', v_pass,
    'pass_rate', case when v_total > 0 then round(100.0 * v_pass / v_total) else 0 end,
    'unique_students', v_unique_users
  );
end $function$;
revoke execute on function public.admin_attempt_stats() from public, anon, authenticated;
grant execute on function public.admin_attempt_stats() to authenticated;

CREATE OR REPLACE FUNCTION public.admin_delete_token(p_token_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  delete from tokens where id = p_token_id and is_used = false;
  return found;
end $function$;
revoke execute on function public.admin_delete_token(uuid) from public, anon, authenticated;
grant execute on function public.admin_delete_token(uuid) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_generate_tokens(p_count integer DEFAULT 10, p_price integer DEFAULT 2000)
 RETURNS text[]
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_codes text[];
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_count < 1 or p_count > 100 then raise exception 'count must be 1-100'; end if;
  if p_price < 0 then raise exception 'invalid price'; end if;

  select array_agg(c) into v_codes from generate_tokens(p_count) c;
  update tokens set price_naira = p_price where token_code = any(v_codes);

  return v_codes;
end $function$;
revoke execute on function public.admin_generate_tokens(integer,integer) from public, anon, authenticated;
grant execute on function public.admin_generate_tokens(integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_attempts(p_search text DEFAULT NULL::text, p_course_id uuid DEFAULT NULL::uuid, p_min_score integer DEFAULT NULL::integer, p_max_score integer DEFAULT NULL::integer, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total int;
  v_rows jsonb;
  v_like text := '%' || coalesce(trim(p_search), '') || '%';
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select count(*) into v_total
  from exam_attempts a
  join profiles p on p.id = a.user_id
  join courses c on c.id = a.course_id
  where (p_search is null or p.username ilike v_like or p.full_name ilike v_like)
    and (p_course_id is null or a.course_id = p_course_id)
    and (p_min_score is null or a.score_percent >= p_min_score)
    and (p_max_score is null or a.score_percent <= p_max_score);

  select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) into v_rows
  from (
    select a.id,
           a.score_percent,
           a.correct_count,
           a.total_questions,
           a.created_at,
           a.course_id,
           c.code as course_code,
           c.name as course_name,
           p.id as user_id,
           p.username,
           p.full_name
    from exam_attempts a
    join profiles p on p.id = a.user_id
    join courses c on c.id = a.course_id
    where (p_search is null or p.username ilike v_like or p.full_name ilike v_like)
      and (p_course_id is null or a.course_id = p_course_id)
      and (p_min_score is null or a.score_percent >= p_min_score)
      and (p_max_score is null or a.score_percent <= p_max_score)
    order by a.created_at desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
  ) r;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end $function$;
revoke execute on function public.admin_list_attempts(text,uuid,integer,integer,integer,integer) from public, anon, authenticated;
grant execute on function public.admin_list_attempts(text,uuid,integer,integer,integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_tokens(p_status text DEFAULT 'all'::text, p_limit integer DEFAULT 100, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total int;
  v_rows jsonb;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select count(*) into v_total from tokens t
  where p_status = 'all'
     or (p_status = 'used' and t.is_used)
     or (p_status = 'unused' and not t.is_used);

  select coalesce(jsonb_agg(r order by r.created_at desc), '[]'::jsonb) into v_rows
  from (
    select t.id, t.token_code, t.is_used, t.used_at, t.created_at, t.price_naira,
           u.email::text as used_by_email
    from tokens t
    left join auth.users u on u.id = t.used_by
    where p_status = 'all'
       or (p_status = 'used' and t.is_used)
       or (p_status = 'unused' and not t.is_used)
    order by t.created_at desc
    limit least(greatest(p_limit, 1), 500) offset greatest(p_offset, 0)
  ) r;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end $function$;
revoke execute on function public.admin_list_tokens(text,integer,integer) from public, anon, authenticated;
grant execute on function public.admin_list_tokens(text,integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_list_users(p_search text DEFAULT NULL::text, p_limit integer DEFAULT 50, p_offset integer DEFAULT 0)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_total int;
  v_rows jsonb;
  v_like text := '%' || coalesce(trim(p_search), '') || '%';
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select count(*) into v_total
  from profiles p join auth.users u on u.id = p.id
  where u.email ilike v_like or p.username ilike v_like
     or p.full_name ilike v_like or p.student_id ilike v_like;

  select coalesce(jsonb_agg(t order by t.created_at desc), '[]'::jsonb) into v_rows
  from (
    select p.id, u.email::text as email, p.username, p.full_name, p.phone,
           p.student_id, p.department, p.academic_year, p.faculty, p.role,
           p.premium_expires_at, p.created_at
    from profiles p join auth.users u on u.id = p.id
    where u.email ilike v_like or p.username ilike v_like
       or p.full_name ilike v_like or p.student_id ilike v_like
    order by p.created_at desc
    limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)
  ) t;

  return jsonb_build_object('total', v_total, 'rows', v_rows);
end $function$;
revoke execute on function public.admin_list_users(text,integer,integer) from public, anon, authenticated;
grant execute on function public.admin_list_users(text,integer,integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_question_counts()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_by_course jsonb;
  v_by_topic  jsonb;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select coalesce(jsonb_object_agg(course_id::text, cnt), '{}'::jsonb)
  into v_by_course
  from (
    select course_id, count(*)::int as cnt
    from questions
    group by course_id
  ) t;

  select coalesce(jsonb_object_agg(topic_id::text, cnt), '{}'::jsonb)
  into v_by_topic
  from (
    select topic_id, count(*)::int as cnt
    from questions
    where topic_id is not null
    group by topic_id
  ) t;

  return jsonb_build_object('by_course', v_by_course, 'by_topic', v_by_topic);
end $function$;
revoke execute on function public.admin_question_counts() from public, anon, authenticated;
grant execute on function public.admin_question_counts() to authenticated;

CREATE OR REPLACE FUNCTION public.admin_recent_activity()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_activations jsonb;
  v_signups jsonb;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) into v_activations
  from (
    select u.email::text as email, t.used_at as at, t.token_code
    from tokens t
    left join auth.users u on u.id = t.used_by
    where t.is_used and t.used_at is not null
    order by t.used_at desc
    limit 5
  ) x;

  select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) into v_signups
  from (
    select p.username, u.email::text as email, p.created_at as at
    from profiles p
    join auth.users u on u.id = p.id
    where p.role = 'student'
    order by p.created_at desc
    limit 5
  ) x;

  return jsonb_build_object(
    'recent_activations', v_activations,
    'recent_signups', v_signups
  );
end $function$;
revoke execute on function public.admin_recent_activity() from public, anon, authenticated;
grant execute on function public.admin_recent_activity() to authenticated;

CREATE OR REPLACE FUNCTION public.admin_set_premium(p_user_id uuid, p_expires_at timestamp with time zone)
 RETURNS timestamp with time zone
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  update profiles set premium_expires_at = p_expires_at where id = p_user_id;
  if not found then raise exception 'user not found'; end if;

  return p_expires_at;
end $function$;
revoke execute on function public.admin_set_premium(uuid,timestamp with time zone) from public, anon, authenticated;
grant execute on function public.admin_set_premium(uuid,timestamp with time zone) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_signups_series(p_days integer DEFAULT 30)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_days   int  := least(greatest(coalesce(p_days, 30), 1), 365);
  v_today  date := (now() at time zone 'Africa/Lagos')::date;
  v_result jsonb;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select coalesce(
           jsonb_agg(
             jsonb_build_object('day', to_char(d.day, 'Mon DD'),
                                'count', coalesce(c.cnt, 0))
             order by d.day
           ), '[]'::jsonb)
  into v_result
  from (
    select v_today - (v_days - 1) + i as day
    from generate_series(0, v_days - 1) as i
  ) d
  left join (
    select (created_at at time zone 'Africa/Lagos')::date as day,
           count(*)::int as cnt
    from profiles
    where role = 'student'
      and created_at >= ((v_today - (v_days - 1))::timestamp at time zone 'Africa/Lagos')
    group by 1
  ) c on c.day = d.day;

  return v_result;
end $function$;
revoke execute on function public.admin_signups_series(integer) from public, anon, authenticated;
grant execute on function public.admin_signups_series(integer) to authenticated;

CREATE OR REPLACE FUNCTION public.admin_stats()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_students int;
  v_premium int;
begin
  if not is_admin() then raise exception 'forbidden'; end if;

  select count(*) into v_students from profiles where role = 'student';
  select count(*) into v_premium  from profiles
    where role = 'student' and premium_expires_at > now();

  return jsonb_build_object(
    'total_students',   v_students,
    'premium_students', v_premium,
    'free_students',    v_students - v_premium,
    'admin_accounts',   (select count(*) from profiles where role = 'super_admin'),
    'tokens_total',     (select count(*) from tokens),
    'tokens_claimed',   (select count(*) from tokens where is_used),
    'tokens_unused',    (select count(*) from tokens where not is_used),
    'revenue_naira',    (select coalesce(sum(price_naira), 0) from tokens where is_used),
    'attempts_total',   (select count(*) from exam_attempts)
  );
end $function$;
revoke execute on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to authenticated;

CREATE OR REPLACE FUNCTION public.admin_update_username(p_user_id uuid, p_username text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if length(trim(p_username)) < 3 then raise exception 'username too short'; end if;

  update profiles set username = trim(p_username) where id = p_user_id;
  if not found then raise exception 'user not found'; end if;
end $function$;
revoke execute on function public.admin_update_username(uuid,text) from public, anon, authenticated;
grant execute on function public.admin_update_username(uuid,text) to authenticated;

CREATE OR REPLACE FUNCTION public.generate_tokens(p_count integer DEFAULT 10)
 RETURNS SETOF text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
declare
  chars constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- 32 chars
  v_code text;
  b bytea;
  j int;
  made int := 0;
begin
  while made < p_count loop
    b := gen_random_bytes(8);
    v_code := 'ACAD-';
    for j in 0..7 loop
      v_code := v_code || substr(chars, (get_byte(b, j) % 32) + 1, 1);
      if j = 3 then v_code := v_code || '-'; end if;
    end loop;
    begin
      insert into tokens (token_code) values (v_code);
      made := made + 1;
      return next v_code;
    exception when unique_violation then
      null; -- collision, try again
    end;
  end loop;
end $function$;
revoke execute on function public.generate_tokens(integer) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_questions_for_course(p_course_id uuid, p_topic_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(id uuid, course_id uuid, topic_id uuid, question_text text, options jsonb, correct_index integer, explanation text, topics jsonb)
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  RETURN QUERY
  SELECT 
    q.id, 
    q.course_id, 
    q.topic_id, 
    q.question_text, 
    q.options, 
    q.correct_index, 
    q.explanation, 
    jsonb_build_object('name', t.name) AS topics -- <-- This is the magic fix
  FROM public.questions q
  LEFT JOIN public.topics t ON q.topic_id = t.id
  WHERE q.course_id = p_course_id 
    AND q.status = 'published'
    AND (p_topic_id IS NULL OR q.topic_id = p_topic_id)
    AND (
      q.is_free
      OR EXISTS (
        SELECT 1 FROM public.profiles p 
        WHERE p.id = auth.uid() AND p.premium_expires_at > now()
      )
    )
  ORDER BY q.created_at, q.id;
END;
$function$;
revoke execute on function public.get_questions_for_course(uuid,uuid) from public, anon, authenticated;
grant execute on function public.get_questions_for_course(uuid,uuid) to anon, authenticated;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  insert into public.profiles
    (id, username, full_name, phone, dob, student_id, faculty, department, academic_year)
  values (
    new.id,
    split_part(new.email, '@', 1) || '_' || substr(new.id::text, 1, 4),
    new.raw_user_meta_data->>'full_name',
    new.raw_user_meta_data->>'phone',
    nullif(new.raw_user_meta_data->>'dob', '')::date,
    new.raw_user_meta_data->>'student_id',
    new.raw_user_meta_data->>'faculty',
    new.raw_user_meta_data->>'department',
    new.raw_user_meta_data->>'academic_year'
  );
  return new;
end $function$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant execute on function public.handle_new_user() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
  select exists (select 1 from profiles where id = auth.uid() and role = 'super_admin');
$function$;
revoke execute on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.redeem_token(p_code text)
 RETURNS json
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(trim(p_code));
  v_token_id uuid;
  v_expiry timestamptz;
  v_fails int;
begin
  if v_uid is null then
    return json_build_object('success', false, 'message', 'Not signed in');
  end if;

  select count(*) into v_fails
  from token_attempts
  where user_id = v_uid and success = false
    and created_at > now() - interval '15 minutes';

  if v_fails >= 5 then
    return json_build_object('success', false,
      'message', 'Too many wrong attempts. Try again in 15 minutes.');
  end if;

  -- lock the row; a concurrent redeemer waits, then finds it used
  select id into v_token_id
  from tokens
  where token_code = v_code and is_used = false
  for update;

  if not found then
    insert into token_attempts (user_id, success) values (v_uid, false);
    return json_build_object('success', false, 'message', 'Invalid or already used token');
  end if;

  update tokens
  set is_used = true, used_by = v_uid, used_at = now()
  where id = v_token_id;

  update profiles
  set premium_expires_at = greatest(coalesce(premium_expires_at, now()), now()) + interval '30 days'
  where id = v_uid
  returning premium_expires_at into v_expiry;

  insert into token_attempts (user_id, success) values (v_uid, true);

  return json_build_object('success', true,
    'message', 'Premium unlocked', 'expires_at', v_expiry);
end $function$;
revoke execute on function public.redeem_token(text) from public, anon, authenticated;
grant execute on function public.redeem_token(text) to authenticated;

CREATE OR REPLACE FUNCTION public.submit_attempt(p_client_uuid uuid, p_course_id uuid, p_answers jsonb)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_uid uuid := auth.uid();
  v_attempt uuid;
  v_total int;
  v_correct int;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  if jsonb_typeof(p_answers) <> 'array' or jsonb_array_length(p_answers) > 200 then
    raise exception 'Invalid or oversized answers payload';
  end if;

  -- already synced? return the existing attempt (safe retries)
  select id into v_attempt
  from exam_attempts
  where client_uuid = p_client_uuid and user_id = v_uid;
  if found then
    return v_attempt;
  end if;

  insert into exam_attempts
    (client_uuid, user_id, course_id, score_percent, correct_count, total_questions)
  values (p_client_uuid, v_uid, p_course_id, 0, 0, 0)
  returning id into v_attempt;

  insert into exam_answers (attempt_id, question_id, selected_index, is_correct)
  select v_attempt,
         q.id,
         (x->>'selected_index')::int,
         coalesce(q.correct_index = (x->>'selected_index')::int, false)
  from jsonb_array_elements(p_answers) x
  join questions q on q.id = (x->>'question_id')::uuid
  where q.course_id = p_course_id
  on conflict (attempt_id, question_id) do nothing;

  select count(*), count(*) filter (where is_correct)
  into v_total, v_correct
  from exam_answers where attempt_id = v_attempt;

  if v_total = 0 then
    raise exception 'No valid answers submitted';
  end if;

  update exam_attempts
  set total_questions = v_total,
      correct_count = v_correct,
      score_percent = round(100.0 * v_correct / v_total)
  where id = v_attempt;

  return v_attempt;
end $function$;
revoke execute on function public.submit_attempt(uuid,uuid,jsonb) from public, anon, authenticated;
grant execute on function public.submit_attempt(uuid,uuid,jsonb) to authenticated;

CREATE OR REPLACE FUNCTION public.touch_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  new.updated_at = now();
  return new;
end $function$;
revoke execute on function public.touch_updated_at() from public, anon, authenticated;
grant execute on function public.touch_updated_at() to anon, authenticated;

CREATE OR REPLACE FUNCTION public.update_student_id(p_new_id text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
BEGIN
  -- Only accept a 9-digit Matric Number
  IF p_new_id !~ '^\d{9}$' THEN
    RAISE EXCEPTION 'You can only update to a 9-digit Matric Number.';
  END IF;

  -- Refuse if the current ID is already a Matric No. (one-time update only)
  IF EXISTS (
    SELECT 1 FROM public.profiles 
    WHERE id = auth.uid() AND student_id ~ '^\d{9}$'
  ) THEN
    RAISE EXCEPTION 'Your Student ID is already a Matric Number and cannot be changed.';
  END IF;

  UPDATE public.profiles 
  SET student_id = p_new_id, updated_at = now()
  WHERE id = auth.uid();
  
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Profile not found';
  END IF;
END;
$function$;
revoke execute on function public.update_student_id(text) from public, anon, authenticated;
grant execute on function public.update_student_id(text) to anon, authenticated;

create policy courses_admin on public.courses for all to authenticated
  using (is_admin())
  with check (is_admin());

create policy courses_select on public.courses for select to authenticated
  using (((is_active AND ((COALESCE(array_length(target_faculties, 1), 0) = 0) OR (EXISTS ( SELECT 1
   FROM profiles
  WHERE ((profiles.id = auth.uid()) AND (profiles.faculty = ANY (courses.target_faculties))))))) OR is_admin()));

create policy answers_select on public.exam_answers for select to authenticated
  using ((EXISTS ( SELECT 1
   FROM exam_attempts a
  WHERE ((a.id = exam_answers.attempt_id) AND ((a.user_id = auth.uid()) OR is_admin())))));

create policy attempts_select on public.exam_attempts for select to authenticated
  using (((user_id = auth.uid()) OR is_admin()));

create policy profiles_select on public.profiles for select to authenticated
  using (((id = auth.uid()) OR is_admin()));

create policy profiles_update on public.profiles for update to authenticated
  using ((id = auth.uid()))
  with check ((id = auth.uid()));

create policy questions_admin on public.questions for all to authenticated
  using (is_admin())
  with check (is_admin());

create policy topics_admin on public.topics for all to authenticated
  using (is_admin())
  with check (is_admin());

create policy topics_select on public.topics for select to authenticated
  using (((EXISTS ( SELECT 1
   FROM courses c
  WHERE ((c.id = topics.course_id) AND c.is_active))) OR is_admin()));

CREATE TRIGGER profiles_touch BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION touch_updated_at();
CREATE TRIGGER on_auth_user_created AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION handle_new_user();
