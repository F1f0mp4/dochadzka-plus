-- Phase 5: audio parts, retention deadline. Run via scripts/db-smoke.sh.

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
  if not coalesce(ok, false) then raise exception 'VOICE CHECK FAILED: %', msg; end if;
  raise notice 'ok  %', msg;
end $$;

reset role;
select l.id as lesson from public.lessons l
join public.profiles p on p.id = l.teacher_id and p.email = 'ucitel@dochadzka.test'
order by l.starts_at limit 1 \gset

-- Teacher uploads a part and tries to keep it for 30 days.
select pg_temp.act_as('ucitel@dochadzka.test');
insert into public.lesson_materials (lesson_id, kind, storage_path, status, delete_after, extracted_text)
values (:'lesson', 'audio', :'lesson' || '/rec-0.webm', 'ready', now() + interval '30 days',
        '{"offsetSec": 0, "durationSec": 180, "chunks": [{"ref": "0:05", "text": "Dobrý deň"}]}');
select pg_temp.check(
  (select delete_after between now() + interval '6 days 23 hours' and now() + interval '7 days 1 minute'
   from public.lesson_materials where lesson_id = :'lesson' and kind = 'audio'),
  'audio expires 7 days after upload, whatever the client sends');

update public.lesson_materials set delete_after = now() + interval '1 year', audio_deleted_at = now()
where lesson_id = :'lesson' and kind = 'audio';
select pg_temp.check(
  (select delete_after < now() + interval '8 days' and audio_deleted_at is null
   from public.lesson_materials where lesson_id = :'lesson' and kind = 'audio'),
  'teacher cannot extend the deadline or fake deletion');

do $$ begin
  insert into public.lesson_materials (lesson_id, kind, storage_path, extracted_text)
  select id, 'audio', id || '/bad.webm', '{"chunks": "nope"}' from public.lessons limit 1;
  raise exception 'VOICE CHECK FAILED: malformed audio transcript accepted';
exception when check_violation then raise notice 'ok  malformed audio transcript is rejected';
end $$;

-- A student cannot add audio to a lesson.
select pg_temp.act_as('student01@student.dochadzka.test');
do $$ begin
  insert into public.lesson_materials (lesson_id, kind, storage_path)
  select id, 'audio', id || '/x.webm' from public.lessons limit 1;
  raise exception 'VOICE CHECK FAILED: student inserted audio';
exception when insufficient_privilege then raise notice 'ok  students cannot upload audio';
end $$;
select pg_temp.check((select count(*) from public.lesson_materials where kind = 'audio') = 0,
                     'students cannot see recordings');

-- The deletion job (server, secret key) clears the file and keeps the transcript.
reset role;
select set_config('request.jwt.claims', '{"role": "service_role"}', false);
update public.lesson_materials set storage_path = null, audio_deleted_at = now()
where lesson_id = :'lesson' and kind = 'audio';
reset role;
select pg_temp.check(
  (select storage_path is null and audio_deleted_at is not null and jsonb_array_length(extracted_text -> 'chunks') = 1
   from public.lesson_materials where lesson_id = :'lesson' and kind = 'audio'),
  'server can mark audio deleted; transcript stays');
delete from public.lesson_materials where lesson_id = :'lesson' and kind = 'audio';
