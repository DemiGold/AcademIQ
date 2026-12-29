-- AcademIQ 2.0, part 4: question reports and course requests.
-- These tables are reached only through functions, so internal notes can never
-- be read by a student.

create table public.question_reports (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions on delete restrict,
  user_id uuid references public.profiles on delete set null,
  reason text not null check (reason in ('wrong_answer', 'wrong_question', 'typo', 'unclear', 'missing_info', 'maths_error', 'duplicate', 'other')),
  details text check (length(details) <= 500),
  status text not null default 'pending' check (status in ('pending', 'under_review', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  seen_at timestamptz,
  check (reason <> 'other' or length(trim(coalesce(details, ''))) >= 5)
);
create unique index one_open_report on public.question_reports (user_id, question_id) where status in ('pending', 'under_review');
create index on public.question_reports (question_id);
create index on public.question_reports (user_id, created_at);
create index on public.question_reports (status, created_at);

-- One group per course asked for, one request per student in it.
create table public.course_request_groups (
  id uuid primary key default gen_random_uuid(),
  code text unique check (code ~ '^[A-Z]{2,4}[0-9]{3}$'),
  title text not null check (length(title) between 3 and 150),
  status text not null default 'pending' check (status in ('pending', 'under_review', 'approved', 'rejected', 'added')),
  student_message text check (length(student_message) <= 300),
  course_id uuid references public.courses on delete set null,
  merged_into uuid references public.course_request_groups,
  created_at timestamptz not null default now(),
  status_changed_at timestamptz not null default now(),
  check (status <> 'rejected' or student_message is not null)
);
create index on public.course_request_groups (course_id);
create index on public.course_request_groups (merged_into);
create table public.course_requests (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.course_request_groups on delete restrict,
  user_id uuid references public.profiles on delete set null,
  code_entered text check (length(code_entered) <= 20),
  title text not null check (length(title) between 3 and 150),
  level smallint not null references public.academic_levels,
  semester smallint not null check (semester in (1, 2)),
  department text not null check (length(department) between 2 and 100),
  details text check (length(details) <= 500),
  created_at timestamptz not null default now(),
  seen_at timestamptz,
  unique (group_id, user_id)
);
create index on public.course_requests (user_id, created_at);

-- What happened, and internal notes. Never editable from the app.
create table public.review_events (
  id bigint generated always as identity primary key,
  question_id uuid references public.questions on delete restrict,
  request_group_id uuid references public.course_request_groups on delete restrict,
  actor_id uuid references public.profiles on delete set null,
  action text not null,
  note text check (length(note) <= 1000),
  details jsonb not null default '{}',
  created_at timestamptz not null default now(),
  check (num_nonnulls(question_id, request_group_id) = 1)
);
create index on public.review_events (question_id);
create index on public.review_events (request_group_id);

alter table public.question_reports enable row level security;
alter table public.course_request_groups enable row level security;
alter table public.course_requests enable row level security;
alter table public.review_events enable row level security;
revoke all on public.question_reports, public.course_request_groups, public.course_requests, public.review_events from anon, authenticated;

-- Keeps the old wording whenever a reported question is edited.
create function public.log_reported_question_edit()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from question_reports where question_id = new.id)
     and (new.question_text, new.options, new.correct_index, new.explanation, new.status)
         is distinct from (old.question_text, old.options, old.correct_index, old.explanation, old.status) then
    insert into review_events (question_id, actor_id, action, details) values (new.id, auth.uid(), 'edited', jsonb_build_object(
      'before', jsonb_build_object('question_text', old.question_text, 'options', old.options, 'correct_index', old.correct_index, 'explanation', old.explanation, 'status', old.status),
      'after', jsonb_build_object('question_text', new.question_text, 'options', new.options, 'correct_index', new.correct_index, 'explanation', new.explanation, 'status', new.status)));
  end if;
  return null;
end $$;
create trigger questions_log_reported after update on public.questions for each row execute function public.log_reported_question_edit();

-- ---------- Students ---------------------------------------------------------
create function public.report_question(p_question_id uuid, p_reason text, p_details text default null)
returns text language plpgsql security definer set search_path = public as $$
declare v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  -- same answer for "locked" and "does not exist"
  if not has_seen_question(p_question_id) then raise exception 'Question not found'; end if;
  perform pg_advisory_xact_lock(hashtextextended('report:' || v_uid, 0));
  if exists (select 1 from question_reports where user_id = v_uid and question_id = p_question_id and status in ('pending', 'under_review')) then
    return 'already_reported';
  end if;
  if (select count(*) from question_reports where user_id = v_uid and created_at > now() - interval '1 day') >= 20 then
    raise exception 'You have sent 20 reports today. Please try again tomorrow.';
  end if;
  insert into question_reports (question_id, user_id, reason, details) values (p_question_id, v_uid, p_reason, nullif(trim(p_details), ''));
  return 'received';
end $$;

create function public.request_course(p_title text, p_level int, p_semester int, p_department text, p_code text default null, p_details text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_group uuid; v_course uuid;
begin
  if v_uid is null then raise exception 'Not signed in'; end if;
  if not exists (select 1 from academic_levels where level = p_level and is_active) then raise exception 'That level is not available yet'; end if;
  if v_code !~ '^[A-Z]{2,4}[0-9]{3}$' then v_code := null; end if;
  -- Already here and open to this student: nothing to request.
  select id into v_course from courses where code = v_code;
  if v_course is not null and can_access_course(v_course) then
    return jsonb_build_object('result', 'available', 'code', v_code);
  end if;

  perform pg_advisory_xact_lock(hashtextextended('course_request:' || coalesce(v_code, v_uid::text), 0));
  if (select count(*) from course_requests where user_id = v_uid and created_at > now() - interval '1 day') >= 10 then
    raise exception 'You have sent 10 requests today. Please try again tomorrow.';
  end if;
  select coalesce(merged_into, id) into v_group from course_request_groups where code = v_code;
  if v_group is null then -- no code: only this student's own identical request counts as a repeat
    select g.id into v_group from course_requests r join course_request_groups g on g.id = r.group_id
    where r.user_id = v_uid and v_code is null and lower(trim(r.title)) = lower(trim(p_title)) limit 1;
  end if;
  if v_group is null then
    insert into course_request_groups (code, title) values (v_code, trim(p_title)) returning id into v_group;
  end if;
  insert into course_requests (group_id, user_id, code_entered, title, level, semester, department, details)
  values (v_group, v_uid, nullif(trim(p_code), ''), trim(p_title), p_level, p_semester, trim(p_department), nullif(trim(p_details), ''))
  on conflict (group_id, user_id) do nothing;
  return jsonb_build_object('result', case when found then 'received' else 'already_requested' end);
end $$;

-- A student's own items, without internal notes or how many others asked.
create function public.my_submissions()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'question_text', q.question_text, 'course_code', c.code,
        'reason', r.reason, 'details', r.details, 'status', r.status, 'created_at', r.created_at,
        'unread', r.status_changed_at > r.created_at and r.status_changed_at > coalesce(r.seen_at, '-infinity')) order by r.created_at desc), '[]')
      from question_reports r join questions q on q.id = r.question_id join courses c on c.id = q.course_id where r.user_id = auth.uid()),
    'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'title', r.title, 'code', coalesce(g.code, r.code_entered),
        'level', r.level, 'semester', r.semester, 'status', g.status, 'message', g.student_message,
        'course_code', case when g.status = 'added' and can_access_course(g.course_id) then (select code from courses where id = g.course_id) end,
        'created_at', r.created_at,
        'unread', g.status_changed_at > r.created_at and g.status_changed_at > coalesce(r.seen_at, '-infinity')) order by r.created_at desc), '[]')
      from course_requests r join course_request_groups g on g.id = r.group_id where r.user_id = auth.uid()));
$$;

create function public.mark_submissions_seen()
returns void language sql security definer set search_path = public as $$
  update question_reports set seen_at = now() where user_id = auth.uid();
  update course_requests set seen_at = now() where user_id = auth.uid();
$$;

-- ---------- Admins -----------------------------------------------------------
create function public.admin_list_question_reports(p_status text default 'open', p_reason text default null, p_course_id uuid default null,
  p_search text default null, p_sort text default 'most', p_limit int default 25, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (
    with g as (
      select q.id question_id, q.question_text, q.status question_status, c.code course_code, t.name topic_name,
             count(*)::int reports, count(distinct r.user_id)::int students,
             count(*) filter (where r.status in ('pending', 'under_review'))::int open,
             jsonb_agg(distinct r.reason) reasons, min(r.created_at) oldest, max(r.created_at) latest,
             bool_or(r.status = 'under_review') in_review
      from question_reports r join questions q on q.id = r.question_id join courses c on c.id = q.course_id left join topics t on t.id = q.topic_id
      where (p_status = 'all' or (p_status = 'open' and r.status in ('pending', 'under_review')) or r.status = p_status)
        and (p_reason is null or r.reason = p_reason) and (p_course_id is null or q.course_id = p_course_id)
        and (p_search is null or q.question_text ilike '%' || p_search || '%')
      group by q.id, c.code, t.name)
    select jsonb_build_object('total', (select count(*) from g), 'rows', (select coalesce(jsonb_agg(x), '[]') from (
      select * from g order by case when p_sort = 'most' then -students end, oldest limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) x)));
end $$;

create function public.admin_question_report_detail(p_question_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (select jsonb_build_object('question', to_jsonb(q) || jsonb_build_object('course_code', c.code, 'topic_name', t.name),
      'students_answered', (select count(distinct a.user_id) from exam_answers ea join exam_attempts a on a.id = ea.attempt_id where ea.question_id = q.id),
      'reports', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'reason', r.reason, 'details', r.details, 'status', r.status,
          'created_at', r.created_at, 'student', coalesce(p.full_name, p.username, 'Deleted account')) order by r.created_at desc), '[]')
        from question_reports r left join profiles p on p.id = r.user_id where r.question_id = q.id),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'action', e.action, 'note', e.note, 'details', e.details,
          'created_at', e.created_at, 'actor', coalesce(p.username, 'Unknown')) order by e.id desc), '[]')
        from review_events e left join profiles p on p.id = e.actor_id where e.question_id = q.id))
    from questions q join courses c on c.id = q.course_id left join topics t on t.id = q.topic_id where q.id = p_question_id);
end $$;

-- Without ids, changes every open report on the question.
create function public.admin_update_question_reports(p_question_id uuid, p_status text default null, p_note text default null, p_report_ids uuid[] default null)
returns int language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_status is not null then
    update question_reports set status = p_status, status_changed_at = clock_timestamp()
    where question_id = p_question_id and status <> p_status
      and case when p_report_ids is null then status in ('pending', 'under_review') else id = any (p_report_ids) end;
    get diagnostics n = row_count;
  end if;
  if n > 0 or nullif(trim(p_note), '') is not null then
    insert into review_events (question_id, actor_id, action, note, details)
    values (p_question_id, auth.uid(), case when n > 0 then 'status' else 'note' end, nullif(trim(p_note), ''),
            case when n > 0 then jsonb_build_object('to', p_status, 'reports', n) else '{}' end);
  end if;
  return n;
end $$;

create function public.admin_list_course_requests(p_status text default 'open', p_search text default null, p_department text default null,
  p_level int default null, p_semester int default null, p_sort text default 'most', p_limit int default 25, p_offset int default 0)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (
    with g as (
      select g.id, g.code, g.title, g.status, g.course_id, g.created_at, g.status_changed_at, count(r.id)::int students,
             jsonb_agg(distinct r.level) levels, jsonb_agg(distinct r.semester) semesters, jsonb_agg(distinct r.department) departments,
             (select c.code from courses c where c.code = g.code) existing_course
      from course_request_groups g join course_requests r on r.group_id = g.id
      where g.merged_into is null
        and (p_status = 'all' or (p_status = 'open' and g.status in ('pending', 'under_review', 'approved')) or g.status = p_status)
        and (p_search is null or g.code ilike '%' || p_search || '%' or g.title ilike '%' || p_search || '%' or r.title ilike '%' || p_search || '%')
        and (p_department is null or r.department = p_department)
        and (p_level is null or r.level = p_level) and (p_semester is null or r.semester = p_semester)
      group by g.id)
    select jsonb_build_object('total', (select count(*) from g),
      'departments', (select coalesce(jsonb_agg(distinct department), '[]') from course_requests),
      'rows', (select coalesce(jsonb_agg(x), '[]') from (
        select * from g order by case when p_sort = 'most' then -students end, created_at limit least(greatest(p_limit, 1), 100) offset greatest(p_offset, 0)) x)));
end $$;

create function public.admin_course_request_detail(p_group_id uuid)
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return (select to_jsonb(g) || jsonb_build_object(
      'course', (select jsonb_build_object('id', c.id, 'code', c.code, 'is_active', coalesce(c.is_active, false),
          'topics', (select count(*) from topics t where t.course_id = c.id),
          'notes', (select count(*) from topics t where t.course_id = c.id and coalesce(trim(t.summary), '') <> ''),
          'questions', (select count(*) from questions q where q.course_id = c.id and q.status = 'published')) from courses c where c.id = g.course_id),
      'same_code_course', (select c.id from courses c where c.code = g.code),
      'requests', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'code_entered', r.code_entered, 'title', r.title, 'level', r.level, 'semester', r.semester,
          'department', r.department, 'details', r.details, 'created_at', r.created_at, 'student', coalesce(p.full_name, p.username, 'Deleted account'))
          order by r.created_at), '[]') from course_requests r left join profiles p on p.id = r.user_id where r.group_id = g.id),
      'similar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'code', o.code, 'title', o.title)), '[]') from course_request_groups o
          where o.id <> g.id and o.merged_into is null and (lower(o.title) like '%' || lower(g.title) || '%' or lower(g.title) like '%' || lower(o.title) || '%')),
      'events', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'action', e.action, 'note', e.note, 'details', e.details, 'created_at', e.created_at,
          'actor', coalesce(p.username, 'Unknown')) order by e.id desc), '[]') from review_events e left join profiles p on p.id = e.actor_id where e.request_group_id = g.id))
    from course_request_groups g where g.id = p_group_id);
end $$;

create function public.admin_update_course_request(p_group_id uuid, p_status text default null, p_note text default null, p_student_message text default null)
returns void language plpgsql security definer set search_path = public as $$
declare g course_request_groups; v_msg text := nullif(trim(p_student_message), '');
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  select * into g from course_request_groups where id = p_group_id for update;
  if not found then raise exception 'Request not found'; end if;
  if p_status = 'rejected' and v_msg is null then raise exception 'Give students a short reason'; end if;
  -- "Added" must mean a student can open it and find something.
  if p_status = 'added' and not exists (
      select 1 from courses c where c.id = g.course_id and c.is_active
        and exists (select 1 from course_offerings o where o.course_id = c.id and o.is_available)
        and (exists (select 1 from questions q where q.course_id = c.id and q.status = 'published')
             or exists (select 1 from topics t where t.course_id = c.id and coalesce(trim(t.summary), '') <> ''))) then
    raise exception 'Link a course that is visible, offered and has questions or notes first';
  end if;
  if p_status is not null and (p_status <> g.status or v_msg is distinct from g.student_message) then
    update course_request_groups set status = p_status, student_message = v_msg, status_changed_at = clock_timestamp() where id = p_group_id;
    insert into review_events (request_group_id, actor_id, action, note, details)
    values (p_group_id, auth.uid(), 'status', nullif(trim(p_note), ''), jsonb_build_object('from', g.status, 'to', p_status, 'message', v_msg));
  elsif nullif(trim(p_note), '') is not null then
    insert into review_events (request_group_id, actor_id, action, note) values (p_group_id, auth.uid(), 'note', trim(p_note));
  end if;
end $$;

create function public.admin_merge_course_requests(p_from uuid, p_into uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if p_from = p_into or (select count(*) from course_request_groups where id in (p_from, p_into) and merged_into is null) <> 2 then
    raise exception 'Choose two different requests';
  end if;
  -- A student in both keeps the earlier place; the other request stays in the history.
  insert into review_events (request_group_id, actor_id, action, details)
  select p_into, auth.uid(), 'duplicate', to_jsonb(r) - 'user_id' from course_requests r
  where r.group_id = p_from and exists (select 1 from course_requests x where x.group_id = p_into and x.user_id = r.user_id);
  update course_requests r set group_id = p_into where r.group_id = p_from
    and not exists (select 1 from course_requests x where x.group_id = p_into and x.user_id = r.user_id);
  update course_request_groups set merged_into = p_into where id = p_from or merged_into = p_from;
  insert into review_events (request_group_id, actor_id, action, details)
  select p_into, auth.uid(), 'merged', jsonb_build_object('title', title, 'code', code) from course_request_groups where id = p_from;
end $$;

-- Links the group to a course, creating it hidden when it does not exist yet.
create function public.admin_create_course_from_request(p_group_id uuid, p_code text, p_name text, p_level int, p_semester int, p_units int default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_course uuid; v_new boolean := false;
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  if not exists (select 1 from course_request_groups where id = p_group_id and status = 'approved') then raise exception 'Approve the request first'; end if;
  if upper(trim(p_code)) !~ '^[A-Z]{2,4}[0-9]{3}$' then raise exception 'Use a code like MTH102'; end if;
  select id into v_course from courses where code = upper(trim(p_code));
  if v_course is null then
    insert into courses (code, name, is_active, credit_units) values (upper(trim(p_code)), trim(p_name), false, p_units) returning id into v_course;
    v_new := true;
  end if;
  insert into course_offerings (course_id, level, semester) values (v_course, p_level, p_semester) on conflict do nothing;
  update course_request_groups set course_id = v_course where id = p_group_id;
  insert into review_events (request_group_id, actor_id, action, details)
  values (p_group_id, auth.uid(), 'course', jsonb_build_object('code', upper(trim(p_code)), 'created', v_new));
  return v_course;
end $$;

create function public.admin_inbox()
returns jsonb language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'forbidden'; end if;
  return jsonb_build_object(
    'reported_questions', (select count(distinct question_id) from question_reports where status = 'pending'),
    'course_requests', (select count(*) from course_request_groups where status = 'pending' and merged_into is null));
end $$;

grant execute on function public.report_question(uuid, text, text), public.request_course(text, int, int, text, text, text),
  public.my_submissions(), public.mark_submissions_seen(),
  public.admin_list_question_reports(text, text, uuid, text, text, int, int), public.admin_question_report_detail(uuid),
  public.admin_update_question_reports(uuid, text, text, uuid[]),
  public.admin_list_course_requests(text, text, text, int, int, text, int, int), public.admin_course_request_detail(uuid),
  public.admin_update_course_request(uuid, text, text, text), public.admin_merge_course_requests(uuid, uuid),
  public.admin_create_course_from_request(uuid, text, text, int, int, int), public.admin_inbox() to authenticated;
