-- Every active course a person can see must have a question count, and the count
-- must match what a quiz would really receive. Creates its own temporary data and
-- always rolls back. Run against a local or staging database, never production.
begin;

insert into auth.users (id, email, raw_user_meta_data)
select md5(n)::uuid, n || '@example.invalid', jsonb_build_object('student_id', '24000000' || length(n), 'faculty', f)
from (values ('t-science', 'Science'), ('t-management', 'Management Sciences'), ('t-premium', 'Science'),
             ('t-nofaculty', null), ('t-admin', null)) v(n, f);
update profiles set role = 'super_admin' where id = md5('t-admin')::uuid;
update profiles set premium_expires_at = now() + interval '1 day' where id = md5('t-premium')::uuid;

insert into courses (id, code, name, target_faculties, is_active) values
  (md5('all')::uuid,    'ZZA101', 'Open to all', '{}', true),
  (md5('sci')::uuid,    'ZZB101', 'Science only', '{Science}', true),
  (md5('man')::uuid,    'ZZC101', 'Management only', '{"Management Sciences"}', true),
  (md5('empty')::uuid,  'ZZD101', 'No published questions', '{}', true),
  (md5('hidden')::uuid, 'ZZE101', 'Hidden', '{}', false);
insert into questions (course_id, question_text, options, correct_index, status, is_free)
select c.id, 'Q' || g, '["a","b","c","d"]', 0, case when c.code = 'ZZD101' then 'draft' else 'published' end, g <= 2
from courses c, generate_series(1, 5) g where c.code like 'ZZ_101';

create function pg_temp.check_person(p_name text, p_expected int) returns void language plpgsql as $$
declare v_seen int; v_bad text;
begin
  perform set_config('request.jwt.claim.sub', md5(p_name)::uuid::text, true);
  perform set_config('request.jwt.claims', jsonb_build_object('sub', md5(p_name)::uuid, 'role', 'authenticated')::text, true);
  set local role authenticated;
  select count(*),
         string_agg(c.code || ' count=' || coalesce(s->>'available_questions', 'MISSING') || ' real=' || r.n, ', ')
           filter (where (s->>'available_questions')::int is distinct from r.n)
    into v_seen, v_bad
  from courses c
  left join jsonb_array_elements(student_course_stats()) s on s->>'course_id' = c.id::text
  cross join lateral (select count(*)::int n from get_questions_for_course(c.id)) r
  where c.is_active and c.code like 'ZZ_101';
  reset role;
  if v_bad is not null then raise exception '% sees wrong counts: %', p_name, v_bad; end if;
  if v_seen <> p_expected then raise exception '% sees % courses, expected %', p_name, v_seen, p_expected; end if;
  raise notice 'ok: % sees % courses, all counts right', p_name, v_seen;
end $$;

select pg_temp.check_person('t-science', 3);
select pg_temp.check_person('t-management', 3);
select pg_temp.check_person('t-premium', 3);
select pg_temp.check_person('t-nofaculty', 2);
select pg_temp.check_person('t-admin', 4);

rollback;
