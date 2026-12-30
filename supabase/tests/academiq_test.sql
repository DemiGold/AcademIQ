-- Tests who can do what, and that the numbers are right. Runs in a throwaway
-- database (see run.sh). Never run it against production.
create schema test;
create table test.ids (name text primary key, id uuid);
grant usage on schema test to authenticated, anon; grant select, insert on test.ids to authenticated;
create function test.id(n text) returns uuid language sql stable as $$ select coalesce((select id from test.ids where name = n), md5(n)::uuid) $$;
create function test.login(n text, aal text default 'aal1') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', md5(n)::uuid, 'role', 'authenticated', 'aal', aal)::text, false) $$;
create function test.ok(label text, pass boolean) returns void language plpgsql as $$
begin if pass is not true then raise exception 'FAILED: %', label; end if; raise notice 'ok: %', label; end $$;
create function test.fails(label text, stmt text, expected text default null) returns void language plpgsql as $$
begin
  begin execute stmt; exception when others then
    if expected is not null and sqlerrm not ilike '%' || expected || '%' then raise exception 'FAILED: % (wrong error: %)', label, sqlerrm; end if;
    raise notice 'ok: %', label; return;
  end;
  raise exception 'FAILED: % (it was allowed)', label;
end $$;

create function test.before() returns quiz_sessions language sql stable security definer set search_path = public as $$ select * from quiz_sessions where id = md5('before')::uuid $$;
-- The position at which a quiz showed an option.
create function test.pick(quiz jsonb, question text, option text) returns int language sql stable as $$
  select (o.n - 1)::int from jsonb_array_elements(quiz->'questions') q, jsonb_array_elements_text(q->'options') with ordinality o(v, n) where q->>'id' = question and o.v = option $$;

-- People, courses and questions -----------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) select md5(n)::uuid, n || '@example.invalid', m || jsonb_build_object('student_id', '24000000' || i)
from (values (1, 'ada', '{"faculty":"Science","level":100}'::jsonb), (2, 'bola', '{"faculty":"Science","academic_year":"Year 1"}'), (3, 'prem', '{"faculty":"Science","level":100}'),
  (4, 'two', '{"faculty":"Science","level":200}'), (5, 'mgmt', '{"faculty":"Management Sciences","level":100}'), (6, 'old', '{"faculty":"Science","academic_year":"Year 4"}'), (7, 'boss', '{}'), (8, 'odd', '{"faculty":"Science","academic_year":"Fresher"}')) v(i, n, m);
update profiles set role = 'super_admin' where id = md5('boss')::uuid;
update profiles set premium_expires_at = now() + interval '9 days' where id = md5('prem')::uuid;
insert into courses (id, code, name, target_faculties, is_active) values (md5('mth')::uuid, 'MTH101', 'Maths', '{Science}', true), (md5('gst')::uuid, 'GST101', 'English', '{}', true),
  (md5('phy')::uuid, 'PHY201', 'Physics', '{}', true), (md5('hid')::uuid, 'HID101', 'Hidden', '{}', false), (md5('non')::uuid, 'NON101', 'Not placed', '{}', true);
insert into course_offerings (course_id, level, semester) values (md5('mth')::uuid, 100, 1), (md5('gst')::uuid, 100, 1), (md5('gst')::uuid, 200, 1), (md5('phy')::uuid, 200, 2), (md5('hid')::uuid, 100, 1);
insert into topics (id, course_id, name, summary) values (md5('t1')::uuid, md5('mth')::uuid, 'Zeta first', 'secret notes here'), (md5('t2')::uuid, md5('mth')::uuid, 'Alpha second', null);
insert into questions (id, course_id, topic_id, question_text, options, correct_index, status, is_free, explanation)
select md5('q' || g)::uuid, md5('mth')::uuid, md5(case when g <= 6 then 't1' else 't2' end)::uuid, 'Q' || g, '["a","b","c","d"]', 1, case when g = 12 then 'draft' else 'published' end, g <= 6, 'because' from generate_series(1, 12) g;
insert into questions (course_id, question_text, options, correct_index, status, is_free) select md5(c)::uuid, 'X' || g, '["a","b","c","d"]', 0, 'published', true from unnest(array['gst', 'phy', 'non', 'hid']) c, generate_series(1, 5) g;

select test.ok('sign-up stores the chosen level', (select current_level = 100 and level_confirmed_session = 2026 from profiles where id = md5('ada')::uuid));
select test.ok('sign-up from the old app still works', (select current_level = 100 and academic_year = 'Year 1' from profiles where id = md5('bola')::uuid));
select test.ok('an unknown year does not break sign-up', (select current_level is null from profiles where id = md5('odd')::uuid));

-- Which courses each person sees, and their counts ----------------------------
create function test.courses() returns text language sql stable as $$ select string_agg(c->>'code' || ':' || (c->>'available_questions'), ' ' order by c->>'code') from jsonb_array_elements(list_my_courses()) c $$;
grant execute on all functions in schema test to authenticated, anon;
set role authenticated;
select test.login('ada');  select test.ok('100 level free student', test.courses() = 'GST101:5 MTH101:6');
select test.login('prem'); select test.ok('100 level premium student', test.courses() = 'GST101:5 MTH101:11');
select test.login('two');  select test.ok('200 level student, with a carry-over course', test.courses() = 'GST101:5 PHY201:5');
select test.login('mgmt'); select test.ok('other faculty', test.courses() = 'GST101:5');
select test.login('old');  select test.ok('a level that is not active keeps every offered course', test.courses() = 'GST101:5 MTH101:6 PHY201:5');
select test.login('boss'); select test.ok('admin sees all active courses and all questions', test.courses() = 'GST101:5 MTH101:11 NON101:5 PHY201:5');
select test.login('ada');
select test.ok('the table shows the same courses as the list', (select string_agg(code, ' ' order by code) from courses) = 'GST101 MTH101');
select test.ok('old app: counts match what a quiz receives', (select bool_and((s->>'available_questions')::int = (select count(*) from get_questions_for_course((s->>'course_id')::uuid))) from jsonb_array_elements(student_course_stats()) s));
select test.ok('old app: no questions from a course not open to me', (select count(*) = 0 from get_questions_for_course(md5('phy')::uuid)));
select test.fails('a student cannot pick an inactive level', 'select set_my_level(300)', 'not available');
select set_my_level(200); select test.ok('changing level changes the courses', test.courses() = 'GST101:5 PHY201:5'); select set_my_level(100);
select test.ok('chapters follow the set order, not the alphabet', (select list_course_topics(md5('mth')::uuid)->0->>'name') = 'Zeta first');

-- Study notes -----------------------------------------------------------------
select test.fails('free student cannot open notes', 'select get_topic_notes(md5(''t1'')::uuid)', 'premium');
select test.fails('free student cannot read notes from the table', 'select summary from topics', 'permission denied');
select test.login('prem'); select test.ok('premium student can open notes', get_topic_notes(md5('t1')::uuid) = 'secret notes here');
select mark_topics_read(array[md5('t1')::uuid, md5('nothing')::uuid]);
select test.ok('read chapters are counted', (select (c->>'topics_read')::int = 1 from jsonb_array_elements(list_my_courses()) c where c->>'code' = 'MTH101'));
select test.fails('premium does not open another level''s notes', 'select get_topic_notes(md5(''phy'')::uuid)', 'not found');

-- Quizzes ---------------------------------------------------------------------
reset role;
create temp table orders as select option_order('["a","b","c","d"]', null) o, option_order('["All of the above","b","c","d"]', 'x') above, option_order('["a","b","c","A, B & C"]', null) letters,
  option_order('["a","b","c","d"]', 'Option A is right') named from generate_series(1, 400) g where g > 0;
select test.ok('every shuffle keeps all four options', (select bool_and(o ~ '^[0-3]{4}$' and o ~ '0' and o ~ '1' and o ~ '2' and o ~ '3') from orders));
select test.ok('an option can land in any place', (select count(*) = 4 and min(n) > 50 from (select count(*) n from orders group by strpos(o, '1')) x));
select test.ok('"All of the above" stays last, and lettered options stay put', (select bool_and(above ~ '0$' and letters = '0123' and named = '0123') and count(distinct above) > 1 from orders));
set role authenticated;
select test.login('ada');
create temp table quiz as select start_quiz(md5('mth')::uuid, null, 0) j; grant all on quiz to public;
select test.ok('a free student gets only free questions', (select jsonb_array_length(j->'questions') = 6 from quiz));
select test.ok('answers are not sent with the quiz', (select j::text !~ 'correct_index|because' from quiz));
select test.fails('cannot start a quiz in a course not open to me', 'select start_quiz(md5(''phy'')::uuid)', 'not found');
select test.fails('no mock exam until an admin sets one', 'select start_quiz(md5(''mth'')::uuid, null, 10, ''mock'')', 'no mock');
insert into test.ids select 'a1', submit_quiz((j->>'quiz_id')::uuid, jsonb_build_object(md5('q1')::uuid, test.pick(j, md5('q1')::uuid::text, 'b'), md5('q2')::uuid, test.pick(j, md5('q2')::uuid::text, 'a')), 95) from quiz;
select test.ok('unanswered questions count against the score', (select (total_questions, correct_count, score_percent, seconds_taken) = (6, 1, 17, 60 + 35) from exam_attempts where id = test.id('a1')));
select test.ok('sending again returns the first result', (select submit_quiz((j->>'quiz_id')::uuid, jsonb_build_object(md5('q2')::uuid, 1)) = test.id('a1') from quiz) and (select count(*) = 1 from exam_attempts));
select test.fails('an answer outside A to D is refused', format('select submit_quiz(%L, ''{"%s":7}'')', start_quiz(md5('mth')::uuid)->>'quiz_id', md5('q1')::uuid));
select test.ok('review shows answers and explanations', (select v->>'correct_count' = '1' and jsonb_array_length(v->'questions') = 6 and v->'questions'->0->>'explanation' = 'because' from get_my_attempt(test.id('a1')) v));
select test.ok('review shows the options in the order the quiz showed them', (select bool_and(r->'options' = q->'options' and r->'options'->>(r->>'correct_index')::int = 'b')
  from quiz, jsonb_array_elements(j->'questions') q join jsonb_array_elements(get_my_attempt(test.id('a1'))->'questions') r on r->>'id' = q->>'id'));
select test.ok('review shows what was picked', (select r->'options'->>(r->>'selected_index')::int = 'a' and not (r->>'is_correct')::boolean from jsonb_array_elements(get_my_attempt(test.id('a1'))->'questions') r where r->>'id' = md5('q2')::uuid::text)
  and (select r->'selected_index' = 'null' from jsonb_array_elements(get_my_attempt(test.id('a1'))->'questions') r where r->>'id' = md5('q3')::uuid::text));
insert into test.ids select 'old1', submit_attempt(gen_random_uuid(), md5('mth')::uuid, jsonb_build_array(jsonb_build_object('question_id', md5('q1')::uuid, 'selected_index', 1), jsonb_build_object('question_id', md5('q9')::uuid, 'selected_index', 1)));
select test.ok('old app: locked questions are ignored', (select count(*) = 1 from exam_answers where attempt_id = test.id('old1')));
select test.ok('mistakes are the questions last answered wrongly', (select jsonb_array_length(list_revision_questions('mistakes', md5('mth')::uuid)) = 5));
create temp table rev as select start_quiz(md5('mth')::uuid, null, 50, 'revision', null, 'mistakes') j;
select test.ok('a revision quiz contains only mistakes', (select jsonb_array_length(j->'questions') = 5 from rev));
select submit_quiz((j->>'quiz_id')::uuid, (select jsonb_object_agg(q->>'id', test.pick(j, q->>'id', 'b')) from jsonb_array_elements(j->'questions') q)) is not null from rev;
select test.ok('a mistake leaves the list once answered correctly', list_revision_questions('mistakes', md5('mth')::uuid) = '[]');
select test.ok('revision does not change the average', (select (c->>'average')::int = 17 and (c->>'attempts')::int = 2 from jsonb_array_elements(my_practice_summary()->'courses') c));
select set_question_saved(md5('q1')::uuid, true);
select test.ok('saved questions are listed', jsonb_array_length(list_revision_questions('saved', md5('mth')::uuid)) = 1);
select test.fails('cannot save, and so read, a locked question', 'select set_question_saved(md5(''q9'')::uuid, true)', 'not found');
select test.ok('history lists attempts', (list_my_attempts()->>'total')::int = 3 and (list_my_attempts(p_min => 90)->>'total')::int = 2 and (list_my_attempts(p_level => 200)->>'total')::int = 0);
select test.login('bola');
select test.fails('another student''s attempt is not found', format('select get_my_attempt(%L)', test.id('a1')), 'not found');
select test.fails('cannot submit another student''s quiz', format('select submit_quiz(%L, ''{}'')', (select j->>'quiz_id' from quiz)), 'not found');
select test.ok('another student''s rows are invisible', (select count(*) = 0 from exam_attempts) and (select count(*) = 0 from exam_answers) and list_my_attempts()->>'total' = '0');
select test.fails('quiz records cannot be read directly', 'select * from quiz_sessions', 'permission denied');

-- GPA records -----------------------------------------------------------------
select test.login('ada');
insert into test.ids select 's1', save_semester(2026, 100, 1, '[{"course_code":"mth 101","units":3,"grade":"A"},{"course_code":"GST101","units":2,"grade":""}]');
select test.ok('a semester is saved with its courses', (select count(*) = 2 and bool_or(course_code = 'MTH 101') from student_course_results));
select test.ok('saving the same semester again replaces it', save_semester(2026, 100, 1, '[{"course_code":"PHY101","units":4,"grade":"B"}]') = test.id('s1'));
select test.ok('and there is still one record', (select count(*) = 1 from student_course_results) and (select count(*) = 1 from student_semesters));
select save_semester(2026, 100, 2, '[{"course_code":"CHM101","units":4,"grade":"B"}]') is not null;
select test.fails('editing cannot create a second record for one semester', format('select save_semester(2026, 100, 2, ''[{"course_code":"A1","units":1}]'', %L)', test.id('s1')), 'already have');
select test.fails('a change made elsewhere is not overwritten', format('select save_semester(2026, 100, 1, ''[{"course_code":"A1","units":1}]'', %L, ''2020-01-01'')', test.id('s1')), 'another device');
select test.fails('the same course twice is refused', 'select save_semester(2025, 100, 1, ''[{"course_code":"A1","units":1},{"course_code":"a1","units":1}]'')', 'twice');
select test.fails('an invented grade is refused', 'select save_semester(2025, 100, 1, ''[{"course_code":"A1","units":1,"grade":"Z"}]'')');
select test.ok('a refused save leaves nothing behind', (select count(*) = 2 from student_semesters));
select test.fails('rows cannot be written directly', 'insert into student_course_results (semester_id, user_id, position, course_code, units) values (gen_random_uuid(), auth.uid(), 1, ''X'', 1)', 'permission denied');
select test.login('bola');
select test.ok('another student sees no records', (select count(*) = 0 from student_semesters) and (select count(*) = 0 from student_course_results));
select test.fails('another student cannot edit a record', format('select save_semester(2026, 100, 1, ''[{"course_code":"A1","units":1}]'', %L)', test.id('s1')), 'not found');
delete from student_semesters;
select test.login('boss', 'aal2');
select test.ok('an admin sees no records', (select count(*) = 0 from student_semesters) and (select count(*) = 0 from student_course_results));
delete from student_semesters;
select test.login('ada'); select test.ok('nobody else could delete them', (select count(*) = 2 from student_semesters));
delete from student_semesters where id = test.id('s1'); select test.ok('deleting a semester removes its courses', (select count(*) = 1 from student_course_results));

-- Question reports ------------------------------------------------------------
select test.ok('a report is received, and a repeat is not doubled', report_question(md5('q1')::uuid, 'typo') = 'received' and report_question(md5('q1')::uuid, 'other', 'again please') = 'already_reported');
select test.fails('"other" needs an explanation', 'select report_question(md5(''q2'')::uuid, ''other'')');
select test.fails('a locked question looks like a missing one', 'select report_question(md5(''q9'')::uuid, ''typo'')', 'not found');
select test.fails('reports cannot be read directly', 'select * from question_reports', 'permission denied');
select test.fails('notes cannot be read directly', 'select * from review_events', 'permission denied');
select test.login('prem'); select start_quiz(md5('mth')::uuid, null, 0) is not null; select report_question(md5('q1')::uuid, 'wrong_answer', 'It is C') = 'received';
select test.ok('a student sees only their own reports', jsonb_array_length(my_submissions()->'reports') = 1);
select test.login('boss');
select test.ok('admin sees one row per question', (select (v->>'total')::int = 1 and v->'rows'->0->>'students' = '2' from admin_list_question_reports() v));
update questions set correct_index = 2 where id = md5('q1')::uuid;
select test.ok('a corrected question stays published and its history is kept', (select v->'question'->>'status' = 'published' and v->'events'->0->'details'->'before'->>'correct_index' = '1' from admin_question_report_detail(md5('q1')::uuid) v));
select test.ok('all open reports can be closed together', admin_update_question_reports(md5('q1')::uuid, 'resolved', 'internal: fixed key') = 2);
select test.login('ada');
select test.ok('the student sees the status but not the note', (select v->'reports'->0->>'status' = 'resolved' and (v->'reports'->0->>'unread')::boolean and v::text !~ 'internal' from my_submissions() v));
select mark_submissions_seen(); select test.ok('seen updates stop being new', not (my_submissions()->'reports'->0->>'unread')::boolean);
select test.ok('past scores do not change when a key is corrected', (select score_percent = 17 from exam_attempts where id = test.id('a1')) and (select bool_or((q->>'updated')::boolean) from jsonb_array_elements(get_my_attempt(test.id('a1'))->'questions') q));

-- Quizzes started before options were shuffled -------------------------------
reset role;
insert into quiz_sessions (id, user_id, course_id, mode, question_ids, duration_seconds) values (md5('before')::uuid, md5('two')::uuid, md5('gst')::uuid, 'practice', (select array_agg(id) from questions where course_id = md5('gst')::uuid), 600);
set role authenticated; select test.login('two');
insert into test.ids select 'before1', submit_quiz(md5('before')::uuid, (select jsonb_object_agg(q, 0) from (select unnest(question_ids) q from test.before()) x), 5);
select test.ok('a quiz started before the change is marked as it was shown', (select v->>'score_percent' = '100' and v->'questions'->0->'options' = '["a","b","c","d"]' and v->'questions'->0->>'selected_index' = '0' from get_my_attempt(test.id('before1')) v));

-- Chapter names ---------------------------------------------------------------
select test.login('boss');
insert into topics (course_id, name) values (md5('gst')::uuid, '01. Listening'), (md5('gst')::uuid, '2) Speaking'), (md5('gst')::uuid, '3.5 GHz chips'), (md5('gst')::uuid, '2D shapes');
select test.ok('a typed chapter number is dropped, other numbers stay', (select array_agg(name order by position) = '{Listening,Speaking,3.5 GHz chips,2D shapes}' from topics where course_id = md5('gst')::uuid));
update topics set name = '07.Listening well' where course_id = md5('gst')::uuid and name = 'Listening';
select test.ok('renaming drops it too and keeps the place', (select position = 1 from topics where course_id = md5('gst')::uuid and name = 'Listening well'));
delete from topics where course_id = md5('gst')::uuid; select test.login('ada');

-- Course requests -------------------------------------------------------------
select test.ok('asking for a course already open says so', request_course('Maths', 100, 1, 'Physics', 'mth 101')->>'result' = 'available');
select test.ok('a request is received once', request_course('Chemistry', 100, 1, 'Physics', 'chm-101')->>'result' = 'received' and request_course('Chem', 100, 1, 'Physics', 'CHM101')->>'result' = 'already_requested');
select test.ok('a request without a code works', request_course('Chemistry I', 100, 1, 'Physics')->>'result' = 'received' and request_course('chemistry i ', 100, 1, 'Physics')->>'result' = 'already_requested');
select test.login('bola'); select request_course('General Chemistry', 100, 1, 'Geology', 'CHM 101', '<b>please</b>');
select test.ok('a student sees only their own request, without the total', (select jsonb_array_length(v->'requests') = 1 and v::text !~ 'students' from my_submissions() v));
select test.login('boss');
insert into test.ids select 'g1', (r->>'id')::uuid from jsonb_array_elements(admin_list_course_requests()->'rows') r where r->>'code' = 'CHM101';
insert into test.ids select 'g2', (r->>'id')::uuid from jsonb_array_elements(admin_list_course_requests()->'rows') r where r->>'code' is null;
select test.ok('the same code is grouped', (admin_list_course_requests()->'rows'->0->>'students')::int = 2 and (admin_list_course_requests()->>'total')::int = 2);
select admin_merge_course_requests(test.id('g2'), test.id('g1'));
select test.ok('merging keeps both students and the history', (admin_list_course_requests()->>'total')::int = 1 and jsonb_array_length(admin_course_request_detail(test.id('g1'))->'events') = 2);
select test.fails('rejecting needs a reason', format('select admin_update_course_request(%L, ''rejected'')', test.id('g1')), 'reason');
select admin_update_course_request(test.id('g1'), 'approved');
insert into test.ids select 'chm', admin_create_course_from_request(test.id('g1'), 'chm101', 'General Chemistry I', 100, 1, 3);
select test.ok('the new course is hidden', (select not is_active from courses where id = test.id('chm')));
select test.fails('an empty or hidden course cannot be announced', format('select admin_update_course_request(%L, ''added'')', test.id('g1')), 'first');
insert into questions (course_id, question_text, options, correct_index, status) values (test.id('chm'), 'C1', '["a","b","c","d"]', 0, 'published'); update courses set is_active = true where id = test.id('chm');
select admin_update_course_request(test.id('g1'), 'added');
select test.login('bola'); select test.ok('the student is told and can open it', (select v->'requests'->0->>'course_code' = 'CHM101' and (v->'requests'->0->>'unread')::boolean from my_submissions() v));

-- Admin tools -----------------------------------------------------------------
select test.login('boss');
select test.ok('import skips repeats', admin_import_questions(md5('gst')::uuid, '[{"question_text":"N1","options":["a","b","c","d"],"correct_index":0},{"question_text":"n1 ","options":["a","b","c","d"],"correct_index":0}]') = '{"added":1,"skipped":1}'
  and admin_import_questions(md5('gst')::uuid, '[{"question_text":"N1","options":["a","b","c","d"],"correct_index":0}]') = '{"added":0,"skipped":1}');
select test.fails('one bad row stops the whole import', 'select admin_import_questions(md5(''gst'')::uuid, ''[{"question_text":"N2","options":["a","b","c","d"],"correct_index":0},{"question_text":"N3","options":["a"],"correct_index":0}]'')');
select test.ok('nothing from the failed import was kept', (select count(*) = 0 from questions where question_text = 'N2'));
select admin_extend_premium(md5('prem')::uuid, 30, 'paid by transfer');
select test.ok('premium is added to what is left', (select premium_expires_at > now() + interval '38 days' from profiles where id = md5('prem')::uuid));
select admin_activate_term((select id from academic_terms where semester = 2));
select test.ok('only one semester is active', (select count(*) = 1 and bool_and(semester = 2) from academic_terms where is_active));
select test.ok('actions are recorded', (select v::text ~ 'premium.extend' and v::text ~ 'academic_terms.update' and v::text ~ 'questions.insert' from admin_list_activity(null, 200) v));
select test.fails('the record cannot be edited', 'delete from admin_activity', 'permission denied');
select test.ok('user filters work', (admin_search_users(null, 'premium')->>'total')::int = 1 and (admin_search_users(null, 'all', 200)->>'total')::int = 1);
reset role; insert into auth.mfa_factors (user_id, status) values (md5('boss')::uuid, 'verified'); set role authenticated;
select test.login('boss');
select test.fails('with a second factor set up, a password alone is not enough', 'select admin_stats()', 'forbidden');
select test.ok('nor for reading tables', (select count(*) = 1 from profiles));
select test.login('boss', 'aal2'); select test.ok('with the second factor used, it is', admin_stats() is not null);

-- Students and visitors against everything ------------------------------------
select test.login('ada');
select test.fails('cannot make myself premium', 'update profiles set premium_expires_at = now() + interval ''1 year''', 'permission denied');
select test.fails('cannot change my student ID directly', 'update profiles set student_id = ''999999999''', 'permission denied');
select test.fails('cannot place courses', 'insert into course_offerings values (md5(''phy'')::uuid, 100, 1)');
select test.ok('cannot read questions directly', (select count(*) = 0 from questions));
reset role;
do $$
declare f record; bad text := '';
begin
  perform test.login('ada');
  for f in select p.oid::regprocedure::text sig, p.proname, (select string_agg('null::' || format_type(t, null), ',' order by n) from unnest(p.proargtypes) with ordinality a(t, n)) args
           from pg_proc p where pronamespace = 'public'::regnamespace and proname like 'admin\_%' loop
    begin
      set local role authenticated; execute format('select %I(%s)', f.proname, coalesce(f.args, '')); bad := bad || f.sig || ' ';
    exception when others then if sqlerrm <> 'forbidden' then bad := bad || f.sig || ' (' || sqlerrm || ') '; end if;
    end;
    reset role;
  end loop;
  perform test.ok('every admin function refuses a student ' || bad, bad = '');
end $$;
select test.ok('visitors can call only the setup function: ' || coalesce(string_agg(proname, ','), ''), coalesce(string_agg(proname, ','), '') = 'get_academic_setup')
  from pg_proc where pronamespace = 'public'::regnamespace and prorettype <> 'trigger'::regtype and has_function_privilege('anon', oid, 'execute');
select test.ok('every table has row security', bool_and(relrowsecurity)) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r';
select test.ok('visitors can read no table: ' || coalesce(string_agg(relname, ','), ''), count(*) = 0) from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and has_table_privilege('anon', oid, 'select');
select test.ok('every owner-rights function fixes its search path', count(*) = 0) from pg_proc where pronamespace = 'public'::regnamespace and prosecdef and proconfig is null;
delete from auth.users where id = md5('ada')::uuid;
select test.ok('deleting an account removes records and unnames reports', (select count(*) = 0 from student_semesters) and (select count(*) = 1 from question_reports where user_id is null));
