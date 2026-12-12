-- RLS smoke tests. Run via scripts/db-smoke.sh (after migrations + seed).
-- Each check raises an exception on failure, so psql -v ON_ERROR_STOP=1 exits non-zero.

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
  if not coalesce(ok, false) then raise exception 'RLS CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

-- ─── seed sanity (as superuser)
select pg_temp.check((select count(*) from public.profiles where role = 'student') = 30, 'seed: 30 students');
select pg_temp.check((select count(*) from public.profiles where role = 'teacher') = 1, 'seed: 1 teacher');
select pg_temp.check((select count(*) from public.subjects) = 3, 'seed: 3 subjects');
select pg_temp.check((select count(distinct subject_id) from public.lessons
                      where (starts_at at time zone 'Europe/Bratislava')::date
                          = (now() at time zone 'Europe/Bratislava')::date) = 3, 'seed: a lesson per subject today');

-- Fixture: a question + key on today's AI lesson, and a lobby session.
insert into public.questions (id, lesson_id, text, options, source, source_ref, approved)
values (md5('q1')::uuid, md5('lesson-0-0')::uuid, 'Je A* optimálny s prípustnou heuristikou?',
        '["Áno","Nie"]', 'slide', '12', false);
insert into public.question_keys values (md5('q1')::uuid, 0);

-- ─── student
select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check((select count(*) from public.profiles where role = 'student') = 1, 'student sees only own student profile');
select pg_temp.check((select count(*) from public.profiles where role <> 'student') = 1, 'student sees only own teacher besides');
select pg_temp.check((select count(*) from public.attendance where user_id <> auth.uid()) = 0, 'student sees only own attendance');
select pg_temp.check((select count(*) from public.lessons) > 0, 'student sees lessons of own groups');
select pg_temp.check((select count(*) from public.questions) = 0, 'student cannot see questions before quiz');
select pg_temp.check((select count(*) from public.question_keys) = 0, 'student cannot see answer keys');
select pg_temp.check((select count(*) from public.quiz_session_secrets) = 0, 'student cannot see join code secrets');

update public.profiles set nickname = 'Nový' where id = auth.uid();
select pg_temp.check((select nickname from public.profiles where id = auth.uid()) = 'Nový', 'student can edit own nickname');

do $$ begin
  update public.profiles set role = 'teacher' where id = auth.uid();
  raise exception 'RLS CHECK FAILED: student changed own role';
exception when insufficient_privilege then raise notice 'ok  student cannot change own role';
end $$;

do $$ begin
  insert into public.attendance (lesson_id, user_id, status) values (md5('lesson-0-0')::uuid, auth.uid(), 'present');
  raise exception 'RLS CHECK FAILED: student wrote own attendance';
exception when insufficient_privilege then raise notice 'ok  student cannot write attendance';
end $$;

do $$ begin
  insert into public.answers (session_id, user_id, question_id, chosen_index, is_correct, answered_ms)
  values (gen_random_uuid(), auth.uid(), md5('q1')::uuid, 0, true, 100);
  raise exception 'RLS CHECK FAILED: student inserted an answer directly';
exception when insufficient_privilege then raise notice 'ok  student cannot insert answers directly';
end $$;

-- ─── teacher
select pg_temp.act_as('ucitel@dochadzka.test');
select pg_temp.check((select count(*) from public.profiles where role = 'student') = 30, 'teacher sees own students');
select pg_temp.check((select count(*) from public.question_keys) = 1, 'teacher sees keys while no session is live');

do $$ begin
  insert into public.quiz_sessions (lesson_id, status) values (md5('lesson-0-0')::uuid, 'running');
  raise exception 'RLS CHECK FAILED: session started with unapproved questions';
exception when raise_exception then raise notice 'ok  cannot start quiz with unapproved questions';
end $$;

update public.questions set approved = true where id = md5('q1')::uuid;
insert into public.quiz_sessions (id, lesson_id, status) values (md5('sess1')::uuid, md5('lesson-0-0')::uuid, 'running');
select pg_temp.check((select started_at is not null from public.quiz_sessions where id = md5('sess1')::uuid), 'start stamps started_at');
select pg_temp.check((select count(*) from public.quiz_session_secrets) = 1, 'teacher sees own session secret');
select pg_temp.check((select count(*) from public.question_keys) = 0, 'teacher cannot read keys while quiz runs');

do $$ begin
  update public.question_keys set correct_index = 1 where question_id = md5('q1')::uuid;
  raise exception 'RLS CHECK FAILED: key changed during live quiz';
exception when raise_exception then raise notice 'ok  keys locked during live quiz';
end $$;

-- override is audited with who/when
-- lesson-1-3 = Databázové systémy in 3 days (no seeded attendance yet)
insert into public.attendance (lesson_id, user_id, status, source)
values (md5('lesson-1-3')::uuid, md5('student02')::uuid, 'excused', 'override');
select pg_temp.check((select overridden_by = auth.uid() and overridden_at is not null from public.attendance
                      where lesson_id = md5('lesson-1-3')::uuid and user_id = md5('student02')::uuid), 'override stamps who/when');
select pg_temp.check((select count(*) from public.attendance_log
                      where lesson_id = md5('lesson-1-3')::uuid and changed_by = auth.uid()) = 1, 'override written to audit log');

do $$ begin
  update public.questions set text = 'Zmenená otázka' where id = md5('q1')::uuid;
  raise exception 'RLS CHECK FAILED: question edited during live quiz';
exception when raise_exception then raise notice 'ok  questions locked during live quiz';
end $$;

insert into public.ai_usage (lesson_id, model, input_tokens, output_tokens) values (md5('lesson-0-0')::uuid, 'test', 10, 20);
select pg_temp.check((select count(*) from public.ai_usage) = 1, 'teacher logs AI usage for own lesson');

update public.lessons set quiz_settings = quiz_settings || '{"question_count": 10}' where id = md5('lesson-1-3')::uuid;
select pg_temp.check((select (quiz_settings->>'question_count')::int from public.lessons where id = md5('lesson-1-3')::uuid) = 10,
                     'teacher edits quiz settings');
do $$ begin
  update public.lessons set teacher_id = md5('student01')::uuid where id = md5('lesson-1-3')::uuid;
  raise exception 'RLS CHECK FAILED: teacher reassigned a lesson';
exception when insufficient_privilege then raise notice 'ok  teacher cannot reassign lessons';
end $$;

-- ─── student during running session (has not joined)
select pg_temp.act_as('student01@student.dochadzka.test');
select pg_temp.check((select count(*) from public.quiz_sessions where status = 'running') = 1, 'student sees running session status');
select pg_temp.check((select count(*) from public.questions) = 0, 'student who did not join sees no questions');
select pg_temp.check((select count(*) from public.ai_usage) = 0, 'student cannot read AI usage');
do $$ begin
  insert into public.ai_usage (lesson_id, model) values (md5('lesson-0-0')::uuid, 'x');
  raise exception 'RLS CHECK FAILED: student logged AI usage';
exception when insufficient_privilege then raise notice 'ok  student cannot log AI usage';
end $$;

-- ─── anon: may submit a pilot request, nothing else
reset role;
do $$ begin perform set_config('request.jwt.claims', '{"role":"anon"}', false); end $$;
set role anon;
insert into public.pilot_requests (name, faculty, email) values ('Test', 'FEI TUKE', 'test@tuke.sk');
select pg_temp.check((select count(*) from public.pilot_requests) = 0, 'anon cannot read pilot requests');
select pg_temp.check((select count(*) from public.lessons) = 0, 'anon sees no lessons');

reset role;
\echo 'All RLS checks passed.'
