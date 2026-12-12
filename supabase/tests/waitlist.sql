-- Teacher waitlist. Run via scripts/db-smoke.sh.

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
  if not coalesce(ok, false) then raise exception 'WAITLIST CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

-- A student opens the teacher app twice: one request, visible to them only.
select pg_temp.act_as('student01@student.dochadzka.test');
select public.request_teacher_access();
select public.request_teacher_access();
select pg_temp.check((select count(*) = 1 and bool_and(not approved) from public.teacher_requests),
                     'a new account joins the waitlist once');
select pg_temp.act_as('student02@student.dochadzka.test');
select pg_temp.check((select count(*) = 0 from public.teacher_requests),
                     'others cannot see the request');

-- Nobody can approve themselves.
select pg_temp.act_as('student01@student.dochadzka.test');
do $$ begin
  update public.teacher_requests set approved = true;
  raise exception 'WAITLIST CHECK FAILED: student approved own request';
exception when insufficient_privilege then raise notice 'ok  students cannot approve themselves';
end $$;
do $$ begin
  insert into public.teacher_requests (user_id, email, full_name, approved)
  select id, email, full_name, true from public.profiles where id = auth.uid();
  raise exception 'WAITLIST CHECK FAILED: student inserted an approved request';
exception when insufficient_privilege then raise notice 'ok  students cannot insert requests directly';
end $$;

-- A teacher never joins the waitlist.
select pg_temp.act_as('ucitel@dochadzka.test');
select public.request_teacher_access();
reset role;
select pg_temp.check((select count(*) = 1 from public.teacher_requests), 'teachers are not waitlisted');

-- The admin ticks the box (dashboard = no RLS): the account becomes a teacher, and back.
update public.teacher_requests set approved = true
where email = 'student01@student.dochadzka.test';
select pg_temp.check(
  (select p.role = 'teacher' and r.approved_at is not null
   from public.profiles p join public.teacher_requests r on r.user_id = p.id
   where p.email = 'student01@student.dochadzka.test'),
  'approving makes the account a teacher');
update public.teacher_requests set approved = false
where email = 'student01@student.dochadzka.test';
select pg_temp.check(
  (select role = 'student' from public.profiles where email = 'student01@student.dochadzka.test'),
  'unticking makes it a student again');
delete from public.teacher_requests;
