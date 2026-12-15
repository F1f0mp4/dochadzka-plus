-- Demo sandbox. Run via scripts/db-smoke.sh.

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
  if not coalesce(ok, false) then raise exception 'DEMO CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

-- Only the service role may reset.
select pg_temp.act_as('student01@student.dochadzka.test');
do $$ begin
  perform public.reset_demo_sandbox('ucitel@demo.dochadzka.test', 'student@demo.dochadzka.test', 'x', true);
  raise exception 'DEMO CHECK FAILED: a user called the reset';
exception when insufficient_privilege then raise notice 'ok  signed-in users cannot reset the sandbox';
end $$;

reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select pg_temp.check((public.reset_demo_sandbox('ucitel@demo.dochadzka.test', 'student@demo.dochadzka.test',
                      'demo-heslo-1', false) ->> 'reset')::boolean, 'first call builds the sandbox');
select pg_temp.check(not (public.reset_demo_sandbox('ucitel@demo.dochadzka.test', 'student@demo.dochadzka.test',
                      'demo-heslo-1', false) ->> 'reset')::boolean, 'a second call within the hour keeps the data');
select pg_temp.check((public.reset_demo_sandbox('ucitel@demo.dochadzka.test', 'student@demo.dochadzka.test',
                      'demo-heslo-1', true) ->> 'reset')::boolean, 'a forced call rebuilds it (idempotent)');
select pg_temp.check((select role = 'teacher' and is_demo from public.profiles where email = 'ucitel@demo.dochadzka.test'),
                     'demo teacher has the teacher role');
select pg_temp.check((select count(*) = 13 from public.profiles where is_demo and role = 'student'),
                     'demo student + 12 classmates');
select pg_temp.check((select encrypted_password = extensions.crypt('demo-heslo-1', encrypted_password)
                      from auth.users where email = 'student@demo.dochadzka.test'), 'demo password is set');

-- Isolation: the demo teacher sees only demo lessons and students, the demo student only the demo group.
select pg_temp.act_as('ucitel@demo.dochadzka.test');
select pg_temp.check((select count(*) > 0 and bool_and(teacher_id = auth.uid()) from public.lessons),
                     'demo teacher sees only own lessons');
select pg_temp.check((select bool_and(is_demo) from public.profiles), 'demo teacher sees only demo profiles');
select pg_temp.check((select count(*) = 6 from public.questions), 'today''s lecture has questions to review');
select pg_temp.act_as('student@demo.dochadzka.test');
select pg_temp.check((select count(*) > 0 and bool_and(g.name = 'DEMO') from public.lessons l
                      join public.groups g on g.id = l.group_id), 'demo student sees only demo lessons');
select pg_temp.check((select count(*) > 0 from public.attendance), 'demo student has attendance history');
select pg_temp.act_as('ucitel@dochadzka.test');
select pg_temp.check((select count(*) = 0 from public.lessons l join public.profiles p on p.id = l.teacher_id
                      where p.is_demo), 'real teacher does not see demo lessons');

-- Credentials stay fixed when changed outside the reset (what GoTrue does for "update user").
reset role;
update auth.users set encrypted_password = 'hijacked', email = 'x@example.com'
where email = 'ucitel@demo.dochadzka.test';
select pg_temp.check((select encrypted_password <> 'hijacked' from auth.users where id = md5('demo-teacher')::uuid),
                     'demo password cannot be changed');
select pg_temp.check((select email = 'ucitel@demo.dochadzka.test' from auth.users where id = md5('demo-teacher')::uuid),
                     'demo email cannot be changed');
update auth.users set encrypted_password = 'changed' where email = 'ucitel@dochadzka.test';
select pg_temp.check((select encrypted_password = 'changed' from auth.users where email = 'ucitel@dochadzka.test'),
                     'other accounts can still change their password');

-- Profile edits by a visitor are undone by the next reset.
select pg_temp.act_as('student@demo.dochadzka.test');
update public.profiles set nickname = 'Hacker' where id = auth.uid();
reset role;
select set_config('request.jwt.claims', '{"role":"service_role"}', false);
select public.reset_demo_sandbox('ucitel@demo.dochadzka.test', 'student@demo.dochadzka.test', 'demo-heslo-1', false);
select pg_temp.check((select nickname = 'Demo' from public.profiles where id = md5('demo-student')::uuid),
                     'reset restores the demo profile');
select pg_temp.check((select is_demo = false from public.profiles where email = 'ucitel@dochadzka.test'),
                     'real accounts are not demo');
