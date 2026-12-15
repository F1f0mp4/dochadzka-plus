-- Demo sandbox: a public demo teacher and demo student (credentials shown on the landing page).
--
-- Isolation:
-- - Both accounts and 12 fake classmates are flagged profiles.is_demo. They live in their own
--   faculty, subjects and group "DEMO"; the demo teacher teaches only demo lessons and the demo
--   student belongs only to the demo group, so RLS keeps them away from every other row.
-- - Their password and email cannot be changed by a signed-in visitor (trigger on auth.users).
-- - The web server uses the offline mock AI/STT providers for demo users (apps/web/src/server/demo.ts).
-- - public.reset_demo_sandbox() rebuilds all demo data. Called nightly by /api/cron/reset-demo and
--   on a demo sign-in when the data is stale. Only the service role may call it.

alter table public.profiles add column is_demo boolean not null default false;
-- Not user-editable: column grants on profiles already list the editable columns explicitly.

create table private.demo_state (
  id             boolean primary key default true check (id),
  last_reset_at  timestamptz
);
insert into private.demo_state (id, last_reset_at) values (true, null);

-- ─────────────────────────────────────────────────────────────── credential protection
-- GoTrue writes auth.users as supabase_auth_admin both for admin calls and for a user's own
-- "update user" request, so the role cannot tell them apart. Demo rows keep their password, email
-- and phone unless the reset function (which sets app.demo_reset) changes them.
create or replace function private.protect_demo_credentials()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(current_setting('app.demo_reset', true), '') <> 'on'
     and exists (select 1 from public.profiles p where p.id = old.id and p.is_demo) then
    new.encrypted_password := old.encrypted_password;
    new.email := old.email;
    new.phone := old.phone;
    new.email_change := '';
    new.email_change_token_new := '';
    new.email_change_token_current := '';
  end if;
  return new;
end;
$$;
revoke all on function private.protect_demo_credentials() from public, anon, authenticated;

create trigger protect_demo_credentials before update on auth.users
  for each row execute function private.protect_demo_credentials();

-- ─────────────────────────────────────────────────────────────── reset
create or replace function public.reset_demo_sandbox(
  p_teacher_email text,
  p_student_email text,
  p_password text,
  p_force boolean default false
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_teacher  uuid := md5('demo-teacher')::uuid;
  v_student  uuid := md5('demo-student')::uuid;
  v_faculty  uuid := md5('demo-faculty')::uuid;
  v_today    date := (now() at time zone 'Europe/Bratislava')::date;
  v_last     timestamptz;
  v_users    uuid[];
  v_lesson   uuid;
  v_q        uuid;
  pw         text := extensions.crypt(p_password, extensions.gen_salt('bf'));
  first_n    text[] := array['Adam','Ema','Jakub','Nina','Samuel','Laura','Marek','Sofia','Filip','Petra','Dominik','Tereza'];
  last_n     text[] := array['Ukážka','Vzorová','Testovací','Príkladová','Ukážka','Vzorová','Testovací','Príkladová','Ukážka','Vzorová','Testovací','Príkladová'];
  nicks      text[] := array['Kométa','Pixel','Turbo','Sova','Raketa','Kvark','Orol','Vlnka','Blesk','Zenit','Delfín','Radar'];
  i          int;
  v_id       uuid;
  v_email    text;
  v_name     text;
begin
  -- One reset at a time.
  perform pg_advisory_xact_lock(hashtext('demo_sandbox'));
  perform set_config('app.demo_reset', 'on', true);

  -- ── accounts: always restored (password, email, role, profile), even when data is kept.
  for i in 0..13 loop
    if i = 0 then
      v_id := v_teacher; v_email := p_teacher_email; v_name := 'Demo učiteľ';
    elsif i = 1 then
      v_id := v_student; v_email := p_student_email; v_name := 'Demo študent';
    else
      v_id := md5('demo-classmate-' || (i - 1))::uuid;
      v_email := 'spoluziak' || lpad((i - 1)::text, 2, '0') || '@demo.dochadzka.test';
      v_name := first_n[i - 1] || ' ' || last_n[i - 1];
    end if;

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
      -- Classmates get no usable password: nobody can sign in as them.
      case when i <= 1 then pw else '' end, now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', v_name), now(), now(),
      '', '', '', ''
    ) on conflict (id) do update set
      email = excluded.email,
      encrypted_password = excluded.encrypted_password,
      email_confirmed_at = coalesce(auth.users.email_confirmed_at, now()),
      email_change = '', email_change_token_new = '', email_change_token_current = '',
      phone = null, banned_until = null, updated_at = now();

    if i <= 1 then
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (v_id, v_id, v_id::text,
              jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
              'email', now(), now(), now())
      on conflict do nothing;
    end if;

    update public.profiles set
      email = v_email,
      role = (case when i = 0 then 'teacher' else 'student' end)::public.user_role,
      is_demo = true,
      full_name = v_name,
      nickname = case when i = 0 then null when i = 1 then 'Demo' else nicks[i - 1] end,
      isic_number = null,
      locale = 'sk',
      show_real_name = false
    where id = v_id;
  end loop;

  -- A visitor may have enrolled MFA on a shared account; it would lock the next visitor out.
  delete from auth.mfa_factors where user_id in (v_teacher, v_student);

  -- ── data: rebuilt when forced, never built, from an earlier day, or older than an hour with no
  -- live quiz (so a visitor in the middle of a quiz is not wiped by the next visitor's sign-in).
  select last_reset_at into v_last from private.demo_state where id;
  if not p_force and v_last is not null
     and (v_last at time zone 'Europe/Bratislava')::date = v_today
     and (v_last > now() - interval '1 hour'
          or exists (select 1 from public.quiz_sessions s join public.lessons l on l.id = s.lesson_id
                     where l.teacher_id = v_teacher and s.status in ('lobby', 'running'))) then
    return jsonb_build_object('reset', false, 'last_reset_at', v_last);
  end if;

  select array_agg(id) into v_users from public.profiles where is_demo;

  -- Lessons of the demo teacher anywhere (only possible through an admin), then the demo catalogue
  -- (cascades to groups, members, lessons, materials, questions, sessions, answers, attendance).
  delete from public.quiz_sessions
  where lesson_id in (select id from public.lessons where teacher_id = v_teacher);
  delete from public.lessons where teacher_id = v_teacher;
  delete from public.faculties where id = v_faculty;
  delete from public.group_members where user_id = any (v_users);
  delete from public.attendance where user_id = any (v_users);
  delete from public.attendance_log where user_id = any (v_users);
  delete from public.badges where user_id = any (v_users);
  delete from public.push_outbox where user_id = any (v_users);
  delete from public.join_attempts where user_id = any (v_users);
  delete from public.teacher_requests where user_id = any (v_users);
  update public.gamification set points_total = 0, streak_current = 0, streak_best = 0
  where user_id = any (v_users);

  insert into public.faculties (id, name) values (v_faculty, 'Ukážková fakulta (demo)');
  insert into public.subjects (id, faculty_id, name, code, min_attendance_pct) values
    (md5('demo-subj-ai')::uuid, v_faculty, 'Umelá inteligencia', 'DEMO-UI', 80),
    (md5('demo-subj-db')::uuid, v_faculty, 'Databázové systémy', 'DEMO-DBS', 80);
  insert into public.groups (id, subject_id, name) values
    (md5('demo-grp-ai')::uuid, md5('demo-subj-ai')::uuid, 'DEMO'),
    (md5('demo-grp-db')::uuid, md5('demo-subj-db')::uuid, 'DEMO');
  insert into public.group_members (group_id, user_id)
  select g, u from unnest(array[md5('demo-grp-ai')::uuid, md5('demo-grp-db')::uuid]) g,
                   unnest(v_users) u
  where u <> v_teacher;

  -- Lessons today −3 … +3, today in both subjects (same layout as the dev seed).
  insert into public.lessons (id, subject_id, group_id, teacher_id, title, type, starts_at, ends_at, room)
  select
    md5('demo-lesson-' || s.idx || '-' || d)::uuid, s.subject_id, s.group_id, v_teacher,
    case ((d + 3 + s.idx) % 3) when 0 then 'Prednáška ' when 1 then 'Cvičenie ' else 'Laboratórium ' end
      || (d + 4) || ' – ' || s.topics[d + 4],
    (case ((d + 3 + s.idx) % 3) when 0 then 'lecture' when 1 then 'seminar' else 'lab' end)::public.lesson_type,
    ((v_today + d) + s.slot) at time zone 'Europe/Bratislava',
    ((v_today + d) + s.slot + interval '90 minutes') at time zone 'Europe/Bratislava',
    s.room
  from (values
    (0, md5('demo-subj-ai')::uuid, md5('demo-grp-ai')::uuid, 'Demo B-204', time '09:00',
       array['Úvod do UI','Agenty a prostredia','Neinformované prehľadávanie','Informované prehľadávanie',
             'Lokálne prehľadávanie','Hry a minimax','Heuristiky']),
    (1, md5('demo-subj-db')::uuid, md5('demo-grp-db')::uuid, 'Demo B-112', time '13:30',
       array['Relačný model','SQL – dotazy','Normalizácia','Indexy','Transakcie','Spojenia tabuliek','Pohľady a triggery'])
  ) as s(idx, subject_id, group_id, room, slot, topics)
  cross join generate_series(-3, 3) d
  where d = 0 or (d + s.idx) % 2 = 0;

  -- Today's AI lecture comes with questions to review, so the quiz can be tried without uploading.
  v_lesson := md5('demo-lesson-0-0')::uuid;
  for i in 1..6 loop
    v_q := md5('demo-question-' || i)::uuid;
    insert into public.questions (id, lesson_id, type, text, options, source, source_ref, difficulty, approved, position)
    values (v_q, v_lesson,
      (case when i = 6 then 'true_false' else 'single' end)::public.question_type,
      (array[
        'Čo určuje heuristická funkcia h(n)?',
        'Kedy je heuristika prípustná?',
        'Ktorý algoritmus rozvíja uzol s najmenším f(n) = g(n) + h(n)?',
        'Čo platí pre greedy best-first search?',
        'Ktorá heuristika je prípustná pre 8-puzzle?',
        'Algoritmus A* s prípustnou heuristikou nájde optimálne riešenie (pri prehľadávaní stromu).'
      ])[i],
      (array[
        '["Odhad ceny z uzla n do cieľa","Presnú cenu z počiatku do n","Počet nasledovníkov uzla n","Hĺbku uzla n v strome"]',
        '["Keď nikdy nepreceňuje skutočnú cenu do cieľa","Keď je vždy rovná nule","Keď preceňuje cenu najviac o 10 %","Keď je monotónne rastúca"]',
        '["Prehľadávanie do šírky","A*","Prehľadávanie do hĺbky","Hill climbing"]',
        '["Je vždy optimálny","Rozvíja uzol s najmenším h(n)","Nepoužíva heuristiku","Rozvíja uzol s najmenším g(n)"]',
        '["Počet zle umiestnených kameňov","Súčet čísel na kameňoch","Počet ťahov od začiatku","Náhodné číslo od 0 do 9"]',
        '["Pravda","Nepravda"]'
      ])[i]::jsonb,
      'slide', (array['4','6','9','8','12','14'])[i],
      (array['easy','medium','easy','medium','hard','medium'])[i]::public.difficulty,
      false, i - 1);
    insert into public.question_keys (question_id, correct_index)
    values (v_q, (array[0, 0, 1, 1, 0, 0])[i]);
  end loop;

  -- Attendance history for lessons already over (deterministic, like the dev seed).
  insert into public.attendance (lesson_id, user_id, status, score_pct, rank, source)
  select l.id, gm.user_id,
    case when h % 100 < 3 then 'excused' when h % 100 < 15 then 'absent' else 'present' end::public.attendance_status,
    case when h % 100 < 3 then null when h % 100 < 15 then (h % 3) * 12 else 38 + (h % 63) end,
    null, 'quiz'
  from public.lessons l
  join public.group_members gm on gm.group_id = l.group_id
  cross join lateral (select abs(hashtext(l.id::text || gm.user_id::text)::bigint) as h) x
  where l.teacher_id = v_teacher and l.ends_at < now();

  update public.gamification g set points_total = s.present_count * 620
  from (select user_id, count(*) filter (where status = 'present') as present_count
        from public.attendance where user_id = any (v_users) group by user_id) s
  where g.user_id = s.user_id;

  update private.demo_state set last_reset_at = now() where id;
  return jsonb_build_object('reset', true, 'last_reset_at', now());
end;
$$;
revoke all on function public.reset_demo_sandbox(text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.reset_demo_sandbox(text, text, text, boolean) to service_role;
