-- Phase 4: gamification triggers, teacher names for students, push tokens and outbox.
-- Run via scripts/db-smoke.sh after quiz_flow.sql.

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
  if not coalesce(ok, false) then raise exception 'STUDENT APP CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

create or replace function pg_temp.uid(p_email text) returns uuid language sql as $$
  select id from public.profiles where email = p_email
$$;

reset role;
-- ─── streaks follow the attendance history (seeded via triggers)
select pg_temp.check(
  (select count(*) from public.gamification g
   where g.streak_best < g.streak_current) = 0, 'best streak is never below the current one');

-- A fresh student with a clean history: present, present, excused, present, absent, present.
create temp table hist as
select l.id as lesson_id, row_number() over (order by l.starts_at) as n
from public.lessons l
where l.group_id in (select group_id from public.group_members where user_id = pg_temp.uid('student07@student.dochadzka.test'))
order by l.starts_at limit 6;
select pg_temp.check((select count(*) from hist) = 6, 'fixture: six lessons of student07');
delete from public.attendance where user_id = pg_temp.uid('student07@student.dochadzka.test');
select pg_temp.check((select streak_current from public.gamification where user_id = pg_temp.uid('student07@student.dochadzka.test')) = 0,
                     'deleting history resets the streak');
insert into public.attendance (lesson_id, user_id, status, source)
select lesson_id, pg_temp.uid('student07@student.dochadzka.test'),
       (array['present','present','excused','present','absent','present'])[n]::public.attendance_status, 'quiz'
from hist;
select pg_temp.check((select streak_current = 1 and streak_best >= 3 from public.gamification
                      where user_id = pg_temp.uid('student07@student.dochadzka.test')),
                     'streak: excused keeps it, absence resets it (current 1, best 3)');

-- Teacher changes the absence to excused: P P E P E P → streak 4.
reset role;
select lesson_id as l5, pg_temp.uid('student07@student.dochadzka.test') as s7 from hist where n = 5 \gset
select pg_temp.act_as('ucitel@dochadzka.test');
update public.attendance set status = 'excused', source = 'override'
where user_id = :'s7' and lesson_id = :'l5';
reset role;
select pg_temp.check((select streak_current from public.gamification
                      where user_id = pg_temp.uid('student07@student.dochadzka.test')) = 4,
                     'override to excused recomputes the streak (4)');

-- ─── points and badges from quiz results
select pg_temp.act_as('ucitel@dochadzka.test');
select pg_temp.check((select count(*) from public.badges where user_id = pg_temp.uid('student01@student.dochadzka.test')
                      and badge_key in ('top3', 'perfect_score')) = 2,
                     'quiz winner from the quiz flow got top3 + perfect_score badges');
reset role;
select points_total as before from public.gamification where user_id = pg_temp.uid('student02@student.dochadzka.test') \gset
insert into public.quiz_results (session_id, user_id, correct, total, score_pct, points, total_ms, rank, passed)
select id, pg_temp.uid('student02@student.dochadzka.test'), 2, 3, 67, 1500, 20000, 5, true
from public.quiz_sessions where status = 'confirmed' limit 1;
select pg_temp.check((select points_total from public.gamification
                      where user_id = pg_temp.uid('student02@student.dochadzka.test')) = :before + 1500,
                     'quiz points are added to the total');
select pg_temp.check(not exists (select 1 from public.badges where user_id = pg_temp.uid('student02@student.dochadzka.test')
                                 and badge_key in ('top3', 'perfect_score')),
                     'rank 5 with 2/3 earns no quiz badge');

-- ─── students cannot write their own gamification
select pg_temp.act_as('student02@student.dochadzka.test');
do $$ begin
  update public.gamification set points_total = 999999 where user_id = auth.uid();
  if found then raise exception 'STUDENT APP CHECK FAILED: student edited points'; end if;
  raise notice 'ok  student cannot edit points';
exception when insufficient_privilege then raise notice 'ok  student cannot edit points';
end $$;
do $$ begin
  insert into public.badges (user_id, badge_key) values (auth.uid(), 'streak_10');
  raise exception 'STUDENT APP CHECK FAILED: student granted a badge';
exception when insufficient_privilege then raise notice 'ok  student cannot grant badges';
end $$;

-- ─── teacher names
select pg_temp.check((select count(*) from public.profiles where role = 'teacher') = 1, 'student sees own teacher''s name');
select pg_temp.check((select count(*) from public.profiles where role = 'student') = 1, 'student still sees only own student profile');

-- ─── notification setting + push tokens
update public.profiles set notifications_enabled = false where id = auth.uid();
select pg_temp.check(not (select notifications_enabled from public.profiles where id = auth.uid()), 'student can turn notifications off');
update public.profiles set notifications_enabled = true where id = auth.uid();
insert into public.push_tokens (token, user_id, platform) values ('ExponentPushToken[student02-a]', auth.uid(), 'ios');
do $$ begin
  insert into public.push_tokens (token, user_id, platform)
  values ('ExponentPushToken[spoof]', (select id from auth.users where email = 'student03@student.dochadzka.test'), 'ios');
  raise exception 'STUDENT APP CHECK FAILED: token for another user';
exception when insufficient_privilege then raise notice 'ok  cannot register a token for someone else';
end $$;
select pg_temp.check((select count(*) from public.push_tokens) = 1, 'student sees only own tokens');
do $$ begin
  perform 1 from public.push_outbox;
  raise exception 'STUDENT APP CHECK FAILED: student read the outbox';
exception when insufficient_privilege then raise notice 'ok  outbox is server-only';
end $$;

select pg_temp.act_as('student05@student.dochadzka.test');
select pg_temp.check((select count(*) from public.push_tokens) = 0, 'other students cannot see the token');

-- ─── outbox: quiz start notifies those not joined; confirm warns those under the minimum
reset role;
select pg_temp.check((select count(*) from public.push_outbox
                      where kind = 'quiz_started'
                        and user_id in (pg_temp.uid('student01@student.dochadzka.test'),
                                        pg_temp.uid('student02@student.dochadzka.test'),
                                        pg_temp.uid('student03@student.dochadzka.test'))) = 0,
                     'students already in the lobby get no "quiz started" push');
select pg_temp.check((select count(*) from public.push_outbox where kind = 'quiz_started') > 10,
                     'the rest of the group gets "quiz started"');
select pg_temp.check((select count(*) from public.push_outbox where kind = 'attendance_low') > 0
                     and not exists (select 1 from public.push_outbox
                                     where kind = 'attendance_low' and (data ->> 'percent')::int >= (data ->> 'minimum')::int),
                     'only students under the minimum get the warning');
