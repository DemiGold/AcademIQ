-- AcademIQ 2.0, part 5: activity history, safe imports, premium and user tools.

create table public.admin_activity (
  id bigint generated always as identity primary key,
  actor_id uuid references public.profiles on delete set null,
  action text not null,
  summary text not null,
  details jsonb not null default '{}',
  created_at timestamptz not null default now()
);
create index on public.admin_activity (created_at desc);
alter table public.admin_activity enable row level security;
revoke all on public.admin_activity from anon, authenticated;

create function public.log_admin(p_action text, p_summary text, p_details jsonb default '{}')
returns void language sql security definer set search_path = public as $$
  insert into admin_activity (actor_id, action, summary, details) values (auth.uid(), p_action, p_summary, p_details);
$$;

-- One entry per statement, so importing 500 questions is one line, not 500.
create function public.log_table_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare n int; v_label text; v_row jsonb;
begin
  if auth.uid() is null or not is_staff() then return null; end if; -- migrations, not people
  if tg_op = 'DELETE' then select count(*), (array_agg(to_jsonb(r)))[1] into n, v_row from old_rows r;
  else select count(*), (array_agg(to_jsonb(r)))[1] into n, v_row from new_rows r; end if;
  if n = 0 then return null; end if;
  v_label := coalesce(v_row->>'code', v_row->>'name', left(v_row->>'question_text', 80),
    case when v_row ? 'session_start' then (v_row->>'session_start') || ' semester ' || (v_row->>'semester') end,
    case when v_row ? 'course_id' then (select code from courses where id = (v_row->>'course_id')::uuid) || ' at ' || (v_row->>'level') || ' level' end,
    v_row->>'level', '');
  perform log_admin(tg_table_name || '.' || lower(tg_op), case when n = 1 then v_label else n || ' rows, first: ' || v_label end,
    jsonb_build_object('count', n) || case when n = 1 and v_row ? 'id' then jsonb_build_object('id', v_row->'id') else '{}' end);
  return null;
end $$;
do $$
declare t text;
begin
  foreach t in array array['courses', 'topics', 'questions', 'academic_levels', 'academic_terms', 'course_offerings'] loop
    execute format('create trigger log_insert after insert on public.%I referencing new table as new_rows for each statement execute function public.log_table_change()', t);
    execute format('create trigger log_update after update on public.%I referencing new table as new_rows for each statement execute function public.log_table_change()', t);
    execute format('create trigger log_delete after delete on public.%I referencing old table as old_rows for each statement execute function public.log_table_change()', t);
  end loop;
end $$;

create function public.admin_list_activity(p_action text default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'total', (select count(*) from admin_activity where p_action is null or action like p_action || '%'),
    'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select a.id, a.action, a.summary, a.details, a.created_at, coalesce(p.username, 'Unknown') actor
      from admin_activity a left join profiles p on p.id = a.actor_id where p_action is null or a.action like p_action || '%'
      order by a.id desc limit least(greatest(p_limit, 1), 200) offset greatest(p_offset, 0)) x));
end $$;

-- ---------- Questions --------------------------------------------------------
-- The same question with the same options cannot be added to a course twice.
create unique index questions_unique on public.questions (course_id, md5(lower(trim(question_text)) || options::text));

-- Adds every row or none. Rows already in the course are skipped and counted,
-- so sending the same file twice adds nothing.
create function public.admin_import_questions(p_course_id uuid, p_rows jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_total int := jsonb_array_length(p_rows); v_added int;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if v_total not between 1 and 2000 then raise exception 'Import between 1 and 2,000 questions at a time'; end if;
  if exists (select 1 from jsonb_array_elements(p_rows) r where nullif(r->>'topic_id', '') is not null
             and not exists (select 1 from topics t where t.id = (r->>'topic_id')::uuid and t.course_id = p_course_id)) then
    raise exception 'A row uses a topic from another course';
  end if;
  insert into questions (course_id, topic_id, question_text, options, correct_index, explanation, academic_session, semester, institution, is_free, status)
  select p_course_id, nullif(r->>'topic_id', '')::uuid, trim(r->>'question_text'), r->'options', (r->>'correct_index')::int,
         nullif(trim(r->>'explanation'), ''), nullif(r->>'academic_session', ''), nullif(r->>'semester', ''), nullif(r->>'institution', ''),
         coalesce((r->>'is_free')::boolean, false), coalesce(r->>'status', 'draft')
  from jsonb_array_elements(p_rows) r
  on conflict do nothing;
  get diagnostics v_added = row_count;
  return jsonb_build_object('added', v_added, 'skipped', v_total - v_added);
end $$;

-- What still needs work, per course.
create function public.admin_content_gaps()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(x order by x.code), '[]') from (
    select c.id, c.code, coalesce(c.is_active, false) is_active, c.credit_units is null no_units,
      not exists (select 1 from course_offerings o where o.course_id = c.id) not_placed,
      (select count(*) from topics t where t.course_id = c.id and coalesce(trim(t.summary), '') = '') topics_without_notes,
      (select count(*) from questions q where q.course_id = c.id and q.status = 'draft') drafts,
      (select count(*) from questions q where q.course_id = c.id and q.topic_id is null) no_topic,
      (select count(*) from questions q where q.course_id = c.id and coalesce(trim(q.explanation), '') = '') no_explanation,
      (select count(*) from questions q where q.course_id = c.id and q.status = 'published' and q.is_free) free_questions
    from courses c) x);
end $$;

-- ---------- Students and premium ---------------------------------------------
create function public.admin_search_users(p_search text default null, p_filter text default 'all', p_level int default null, p_limit int default 50, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (
    with u as (
      select p.id, a.email::text email, p.username, p.full_name, p.phone, p.student_id, p.faculty, p.department, p.academic_year,
             p.current_level, p.role, p.premium_expires_at, p.created_at
      from profiles p join auth.users a on a.id = p.id
      where (p_search is null or a.email ilike '%' || p_search || '%' or p.username ilike '%' || p_search || '%'
             or p.full_name ilike '%' || p_search || '%' or p.student_id ilike '%' || p_search || '%')
        and (p_level is null or p.current_level = p_level)
        and case p_filter when 'premium' then coalesce(p.premium_expires_at > now(), false) and p.role = 'student'
                          when 'free' then not coalesce(p.premium_expires_at > now(), false) and p.role = 'student'
                          when 'admin' then p.role = 'super_admin' else true end)
    select jsonb_build_object('total', (select count(*) from u), 'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select * from u order by created_at desc limit least(greatest(p_limit, 1), 1000) offset greatest(p_offset, 0)) x)));
end $$;

-- Adds days to whatever the student has now, so it cannot undo a token they
-- redeemed a moment ago. Zero or fewer days ends premium.
create function public.admin_extend_premium(p_user_id uuid, p_days int, p_reason text)
returns timestamptz language plpgsql security definer set search_path = public as $$
declare v_until timestamptz;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if length(trim(coalesce(p_reason, ''))) < 3 then raise exception 'Give a short reason'; end if;
  if p_days > 730 then raise exception 'Two years at most'; end if;
  update profiles set premium_expires_at = case when p_days > 0 then greatest(coalesce(premium_expires_at, now()), now()) + make_interval(days => p_days) end
  where id = p_user_id returning premium_expires_at into v_until;
  if not found then raise exception 'user not found'; end if;
  perform log_admin(case when p_days > 0 then 'premium.extend' else 'premium.end' end, (select coalesce(username, 'student') from profiles where id = p_user_id),
    jsonb_build_object('user_id', p_user_id, 'days', p_days, 'reason', trim(p_reason), 'until', v_until));
  return v_until;
end $$;

-- The same functions as before, now leaving a trace.
create or replace function public.admin_set_premium(p_user_id uuid, p_expires_at timestamptz)
returns timestamptz language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  update profiles set premium_expires_at = p_expires_at where id = p_user_id;
  if not found then raise exception 'user not found'; end if;
  perform log_admin('premium.set', (select coalesce(username, 'student') from profiles where id = p_user_id), jsonb_build_object('user_id', p_user_id, 'until', p_expires_at));
  return p_expires_at;
end $$;
create or replace function public.admin_update_username(p_user_id uuid, p_username text)
returns void language plpgsql security definer set search_path = public as $$
declare v_old text;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if length(trim(p_username)) < 3 then raise exception 'username too short'; end if;
  select username into v_old from profiles where id = p_user_id;
  if not found then raise exception 'user not found'; end if;
  update profiles set username = trim(p_username) where id = p_user_id;
  perform log_admin('user.username', trim(p_username), jsonb_build_object('user_id', p_user_id, 'before', v_old));
end $$;
create or replace function public.admin_generate_tokens(p_count integer default 10, p_price integer default 2000)
returns text[] language plpgsql security definer set search_path = public as $$
declare v_codes text[];
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_count < 1 or p_count > 100 then raise exception 'count must be 1-100'; end if;
  if p_price < 0 then raise exception 'invalid price'; end if;
  select array_agg(c) into v_codes from generate_tokens(p_count) c;
  update tokens set price_naira = p_price where token_code = any (v_codes);
  perform log_admin('tokens.create', p_count || ' tokens', jsonb_build_object('count', p_count, 'price', p_price));
  return v_codes;
end $$;
create or replace function public.admin_delete_token(p_token_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
declare v_code text;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  delete from tokens where id = p_token_id and is_used = false returning token_code into v_code;
  if v_code is null then return false; end if;
  perform log_admin('tokens.delete', left(v_code, 9) || '-****');
  return true;
end $$;

-- ---------- Tighter table permissions ----------------------------------------
-- Row rules already blocked these. This removes what no app uses.
revoke all on public.courses, public.topics, public.questions, public.exam_attempts, public.exam_answers from anon;
revoke truncate, references, trigger on public.courses, public.topics, public.questions, public.exam_attempts, public.exam_answers from authenticated;
-- Students changed locked details (student ID, department) by calling the API directly.
revoke update on public.profiles from authenticated;
revoke update (username, full_name, phone, dob, student_id, department, academic_year) on public.profiles from authenticated;

-- Check the admin role once per query instead of once per row.
alter policy courses_admin on public.courses using ((select is_admin())) with check ((select is_admin()));
alter policy topics_admin on public.topics using ((select is_admin())) with check ((select is_admin()));
alter policy questions_admin on public.questions using ((select is_admin())) with check ((select is_admin()));
alter policy profiles_select on public.profiles using (id = (select auth.uid()) or (select is_admin()));
alter policy attempts_select on public.exam_attempts using (user_id = (select auth.uid()) or (select is_admin()));

grant execute on function public.admin_list_activity(text, int, int), public.admin_import_questions(uuid, jsonb), public.admin_content_gaps(),
  public.admin_search_users(text, text, int, int, int), public.admin_extend_premium(uuid, int, text) to authenticated;

-- Admins read notes here, because the table itself will stop showing them.
create function public.admin_course_topics(p_course_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'position', t.position, 'summary', t.summary,
      'questions', (select count(*) from questions q where q.topic_id = t.id)) order by t.position, t.name), '[]')
    from topics t where t.course_id = p_course_id);
end $$;
grant execute on function public.admin_course_topics(uuid) to authenticated;
