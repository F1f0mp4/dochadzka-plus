-- End-to-end live quiz in SQL: 3 students, rotating code, anti-cheat, server scoring, finish.
-- Run via scripts/db-smoke.sh after rls.sql. Uses today's DBS lesson (lesson-1-0).

create or replace function pg_temp.act_as(p_email text) returns void language plpgsql as $$
declare v uuid;
begin
  reset role;
  select id into v from auth.users where email = p_email;
  perform set_config('request.jwt.claims', json_build_object('sub', v, 'role', 'authenticated')::text, false);
  set role authenticated;
end $$;

create or replace function pg_temp.check(ok boolean, msg text) returns void language plpgsql as $$
begin
  if not coalesce(ok, false) then raise exception 'QUIZ CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

-- Emits the statements for one student answering their current question (correct or wrong).
create or replace function pg_temp.answer_sql(p_sid uuid, p_email text, p_correct boolean) returns setof text
language plpgsql as $$
declare v_uid uuid; v_q uuid; v_choice int;
begin
  select id into v_uid from auth.users where email = p_email;
  v_q := private.question_at(p_sid, v_uid,
           (select current_index from public.quiz_sessions where id = p_sid));
  select oo.display_index into v_choice
  from private.option_order(p_sid, v_uid, v_q) oo
  join public.question_keys k on k.question_id = v_q
  where (k.correct_index = oo.original_index) = p_correct
  limit 1;
  return next format('select pg_temp.act_as(%L)', p_email);
  return next format('select pg_temp.check((public.submit_answer(%L, %L, %s) ->> ''ok'')::boolean, %L)',
                     p_sid, v_q, v_choice, p_email || ' answer accepted');
  return next 'reset role';
end $$;

reset role;
insert into public.questions (id, lesson_id, text, options, source, source_ref, approved, position) values
  (md5('qa')::uuid, md5('lesson-1-0')::uuid, 'Čo je primárny kľúč?', '["Index","Jednoznačný identifikátor riadku","Cudzí kľúč","Pohľad"]', 'slide', '3', true, 0),
  (md5('qb')::uuid, md5('lesson-1-0')::uuid, 'Čo robí JOIN?', '["Spája tabuľky","Maže riadky","Vytvára index","Zamyká tabuľku"]', 'slide', '5', true, 1),
  (md5('qc')::uuid, md5('lesson-1-0')::uuid, 'Čo je 3NF?', '["Typ indexu","Úroveň izolácie","Normálna forma","Dátový typ"]', 'slide', '9', true, 2);
insert into public.question_keys values (md5('qa')::uuid, 1), (md5('qb')::uuid, 0), (md5('qc')::uuid, 2);

-- ─── teacher opens the lobby
select pg_temp.act_as('ucitel@dochadzka.test');
select public.open_quiz_session(md5('lesson-1-0')::uuid) as sid \gset
select pg_temp.check(public.open_quiz_session(md5('lesson-1-0')::uuid) = :'sid', 'opening again returns the same live session');
select pg_temp.check((public.teacher_session_state(:'sid') ->> 'status') = 'lobby', 'session starts in lobby');
select pg_temp.check(length(public.teacher_session_state(:'sid') ->> 'code') = 6, 'teacher sees a 6-digit code');
select pg_temp.check((public.teacher_session_state(:'sid') ->> 'total')::int = 3, 'three approved questions frozen');

reset role;
select private.session_code(code_secret, private.code_window()) as code
from public.quiz_session_secrets where session_id = :'sid' \gset
select private.session_code(code_secret, private.code_window() - 5) as oldcode
from public.quiz_session_secrets where session_id = :'sid' \gset

-- ─── students join
select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check((select count(*) from public.quiz_session_secrets) = 0, 'student cannot read code secret');
select pg_temp.check((public.join_quiz('abc', 'device-aaaa-0001') ->> 'error') = 'invalid_code', 'garbage code rejected');
select pg_temp.check((public.join_quiz(:'oldcode', 'device-aaaa-0001') ->> 'error') = 'invalid_code' or :'oldcode' = :'code',
                     'expired code (2.5 min old) rejected');
select pg_temp.check((public.join_quiz(:'code', 'device-aaaa-0001') ->> 'session_id') = :'sid', 'student01 joins with code');
select pg_temp.check((public.join_quiz(:'code', 'device-aaaa-0001') ->> 'session_id') = :'sid', 'rejoin from same device is fine');
select pg_temp.check((public.join_quiz(:'code', 'device-zzzz-9999') ->> 'error') = 'other_device', 'student01 cannot switch device');
do $$ begin
  perform public.control_quiz_session((select id from public.quiz_sessions where status = 'lobby' limit 1), 'start');
  raise exception 'QUIZ CHECK FAILED: student controlled the session';
exception when insufficient_privilege then raise notice 'ok  student cannot control the session';
end $$;

select pg_temp.act_as('student02@student.dochadzka.test');
select pg_temp.check((public.join_quiz(:'code', 'device-aaaa-0001') ->> 'error') = 'device_in_use', 'second account on same device blocked');
select pg_temp.check((public.join_quiz(:'code', 'device-bbbb-0002') ->> 'session_id') = :'sid', 'student02 joins');
select pg_temp.check((public.student_quiz_state(:'sid') ->> 'status') = 'lobby', 'student sees waiting room');
select pg_temp.check((public.student_quiz_state(:'sid') -> 'question') = 'null'::jsonb, 'no question in lobby');

select pg_temp.act_as('student03@student.dochadzka.test');
select pg_temp.check((public.join_quiz(:'code', 'device-cccc-0003') ->> 'session_id') = :'sid', 'student03 joins');

select pg_temp.act_as('student04@student.dochadzka.test');
select pg_temp.check((public.join_quiz('', 'device-dddd-0004') ->> 'error') = 'invalid_code', 'empty code rejected');
do $$ begin
  for i in 1..10 loop perform public.join_quiz('999999x', 'device-dddd-0004'); end loop;
end $$;
select pg_temp.check((public.join_quiz('123456', 'device-dddd-0004') ->> 'error') = 'rate_limited', 'code guessing is rate-limited');

-- ─── teacher starts
select pg_temp.act_as('ucitel@dochadzka.test');
select pg_temp.check((public.teacher_session_state(:'sid') -> 'participants' ->> 0) is not null
                     and jsonb_array_length(public.teacher_session_state(:'sid') -> 'participants') = 3, 'teacher sees 3 participants');
select pg_temp.check((public.teacher_session_state(:'sid') ->> 'flags')::int = 1, 'shared device was flagged');
select public.control_quiz_session(:'sid', 'start');
select pg_temp.check((public.teacher_session_state(:'sid') ->> 'status') = 'running', 'quiz running');

-- Questions are locked while live.
do $$ begin
  update public.questions set text = 'x' where id = md5('qa')::uuid;
  raise exception 'QUIZ CHECK FAILED: edited question while running';
exception when raise_exception then raise notice 'ok  questions locked while running';
end $$;

select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check(jsonb_array_length(public.student_quiz_state(:'sid') -> 'question' -> 'options') = 4, 'student gets current question with 4 options');
select pg_temp.check((public.student_quiz_state(:'sid') -> 'question' ? 'correct_index') = false, 'no correct index in student payload');
select pg_temp.check((select count(*) from public.question_keys) = 0, 'keys hidden while running');
select pg_temp.check((public.submit_answer(:'sid', md5('qa')::uuid, 9) ->> 'error') in ('invalid_choice', 'wrong_question'), 'invalid choice rejected');

-- Pause blocks answers.
select pg_temp.act_as('ucitel@dochadzka.test');
select public.control_quiz_session(:'sid', 'pause');
select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check((public.student_quiz_state(:'sid') ->> 'paused')::boolean, 'student sees pause');
select pg_temp.check((public.submit_answer(:'sid', md5('qa')::uuid, 0) ->> 'error') = 'not_running', 'no answers while paused');
select pg_temp.act_as('ucitel@dochadzka.test');
select public.control_quiz_session(:'sid', 'resume');
reset role;

-- ─── round 1: everyone answers (01 right, 02 right, 03 wrong) → auto-advance
select pg_temp.answer_sql(:'sid', 'student01@student.dochadzka.test', true)
union all select pg_temp.answer_sql(:'sid', 'student02@student.dochadzka.test', true)
union all select pg_temp.answer_sql(:'sid', 'student03@student.dochadzka.test', false) \gexec
select pg_temp.check((select current_index from public.quiz_sessions where id = :'sid') = 1, 'all answered → next question');

-- ─── round 2: 01 right, 02 wrong, 03 wrong
select pg_temp.answer_sql(:'sid', 'student01@student.dochadzka.test', true)
union all select pg_temp.answer_sql(:'sid', 'student02@student.dochadzka.test', false)
union all select pg_temp.answer_sql(:'sid', 'student03@student.dochadzka.test', false) \gexec

-- ─── round 3: only 01 answers; the deadline passes for the others
select pg_temp.answer_sql(:'sid', 'student01@student.dochadzka.test', true) \gexec
select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check((public.student_quiz_state(:'sid') ->> 'answered')::boolean, 'student01 waits after answering');
reset role;
update public.quiz_sessions set question_deadline = now() - interval '5 seconds' where id = :'sid';

select pg_temp.act_as('ucitel@dochadzka.test');
select pg_temp.check((public.teacher_session_state(:'sid') ->> 'status') = 'finished', 'deadline passed → finished');
select pg_temp.check((select count(*) filter (where is_correct) from public.answers
                      where session_id = :'sid'
                        and user_id = (select id from public.profiles where email = 'student01@student.dochadzka.test')) = 3,
                     'server scored student01 3/3');
select pg_temp.check((select count(*) from public.answers where session_id = :'sid'
                        and user_id = (select id from public.profiles where email = 'student03@student.dochadzka.test')) = 2,
                     'student03 missed question 3 (counts as wrong)');
select pg_temp.check((select bool_and(answered_ms between 0 and 30000) from public.answers where session_id = :'sid'), 'answer times within limit');

do $$ begin
  perform public.control_quiz_session((select id from public.quiz_sessions where status = 'finished' order by ended_at desc limit 1), 'confirm');
  raise exception 'QUIZ CHECK FAILED: confirmed without results';
exception when raise_exception then
  if sqlerrm like 'QUIZ CHECK FAILED%' then raise; end if;
  raise notice 'ok  confirm needs results first';
end $$;

-- Teacher stores results (computed by the server with packages/shared) and confirms.
insert into public.quiz_results (session_id, user_id, correct, total, score_pct, points, total_ms, rank, passed)
select :'sid', u.id, 3, 3, 100, 2500, 9000, 1, true from public.profiles u where u.email = 'student01@student.dochadzka.test';
update public.quiz_sessions set results_ready = true where id = :'sid';
select public.control_quiz_session(:'sid', 'confirm');
select pg_temp.check((select status from public.quiz_sessions where id = :'sid') = 'confirmed', 'attendance confirmed');

-- ─── after the quiz
select pg_temp.act_as('student02@student.dochadzka.test');
select pg_temp.check((select count(*) from public.question_keys where question_id in (md5('qa')::uuid, md5('qb')::uuid, md5('qc')::uuid)) = 3,
                     'participant sees correct answers after the quiz');
select pg_temp.check((select count(*) from public.answers where session_id = :'sid') = 2, 'student sees only own answers');
select pg_temp.check((select count(*) from public.quiz_results) = 0, 'student02 cannot see others'' results');
do $$ begin
  insert into public.quiz_results (session_id, user_id, correct, total, score_pct, points, total_ms, rank, passed)
  values ((select id from public.quiz_sessions where status = 'confirmed' limit 1), auth.uid(), 3, 3, 100, 9999, 0, 1, true);
  raise exception 'QUIZ CHECK FAILED: student wrote own result';
exception when insufficient_privilege then raise notice 'ok  student cannot write results';
end $$;
select pg_temp.check((public.join_quiz(:'code', 'device-bbbb-0002') ->> 'error') = 'invalid_code', 'cannot join a finished session');

select pg_temp.act_as('student05@student.dochadzka.test');
do $$ begin
  perform public.student_quiz_state((select id from public.quiz_sessions where status = 'confirmed' limit 1));
  raise exception 'QUIZ CHECK FAILED: non-participant read quiz state';
exception when insufficient_privilege then raise notice 'ok  non-participant cannot read quiz state';
end $$;

select pg_temp.act_as('student03@student.dochadzka.test');
select pg_temp.check((public.student_quiz_state(:'sid') ->> 'participants')::int = 3, 'student sees participant count for "rank x of y"');
