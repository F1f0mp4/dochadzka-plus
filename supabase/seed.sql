-- Dochádzka+ — development seed data. NEVER run against a production project.
-- 1 faculty · 3 subjects (1 group each) · 1 teacher · 30 students · 7 days of lessons around today
-- (today has a lesson in every subject), plus attendance history for past lessons.
--
-- Dev sign-in (password grant, only for this seed):
--   teacher:  ucitel@dochadzka.test
--   students: student01@student.dochadzka.test … student30@student.dochadzka.test
--   password: Dochadzka-dev-2026   (same for all seed accounts)
--
-- IDs are deterministic (md5 → uuid) so the seed can be referenced from tests.

-- ───────────────────────────────────────────── auth users (+ profiles via trigger)
do $$
declare
  first_m  text[] := array['Martin','Tomáš','Peter','Jakub','Lukáš','Marek','Adam','Samuel','Michal','Filip','Dominik','Matej','Patrik','Šimon','Daniel'];
  last_m   text[] := array['Novák','Horváth','Varga','Tóth','Kováč','Baláž','Molnár','Szabó','Lukáč','Kollár','Mészáros','Oravec','Hudák','Polák','Štefanko'];
  first_f  text[] := array['Lucia','Simona','Kristína','Veronika','Natália','Ema','Sofia','Laura','Nina','Petra','Michaela','Zuzana','Barbora','Tereza','Dominika'];
  last_f   text[] := array['Nováková','Horváthová','Vargová','Tóthová','Kováčová','Balážová','Molnárová','Szabóová','Lukáčová','Kollárová','Mészárosová','Oravcová','Hudáková','Poláková','Štefanková'];
  nicks    text[] := array['Kométa','Pixel','Turbo','Sova','Bystrík','Raketa','Kvark','Orol','Vlnka','Blesk',
                           'Atóm','Zenit','Lišiak','Delfín','Čip','Nova','Radar','Kaktus','Iskra','Polárka',
                           'Vektor','Meteor','Kód','Sokol','Jantár','Bajt','Orbit','Echo','Tiger','Hviezda'];
  v_id     uuid;
  v_email  text;
  v_name   text;
  i        int;
  pw       text := extensions.crypt('Dochadzka-dev-2026', extensions.gen_salt('bf'));
begin
  for i in 0..30 loop
    if i = 0 then
      v_id := md5('teacher')::uuid;
      v_email := 'ucitel@dochadzka.test';
      v_name := 'Ing. Jana Kováčová, PhD.';
    else
      v_id := md5('student' || lpad(i::text, 2, '0'))::uuid;
      v_email := 'student' || lpad(i::text, 2, '0') || '@student.dochadzka.test';
      v_name := case when i % 2 = 1
        then first_m[(i + 1) / 2] || ' ' || last_m[((i * 7) % 15) + 1]
        else first_f[i / 2] || ' ' || last_f[((i * 11) % 15) + 1] end;
    end if;

    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, email_change, email_change_token_new, recovery_token
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, pw, now(),
      '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', v_name), now(), now(),
      '', '', '', ''
    ) on conflict (id) do nothing;

    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (v_id, v_id, v_id::text,
            jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
            'email', now(), now(), now())
    on conflict do nothing;

    if i = 0 then
      update public.profiles set role = 'teacher', full_name = v_name where id = v_id;
    else
      update public.profiles set role = 'student', full_name = v_name, nickname = nicks[i],
             isic_number = case when i % 3 = 0 then null else 'S421' || lpad((100000 + i * 37)::text, 6, '0') || 'K' end
      where id = v_id;
    end if;
  end loop;
end $$;

-- ───────────────────────────────────────────── catalogue
insert into public.faculties (id, name) values
  (md5('fei')::uuid, 'Fakulta elektrotechniky a informatiky')
on conflict do nothing;

insert into public.subjects (id, faculty_id, name, code, min_attendance_pct) values
  (md5('subj-ai')::uuid,  md5('fei')::uuid, 'Umelá inteligencia',   'UINT', 80),
  (md5('subj-db')::uuid,  md5('fei')::uuid, 'Databázové systémy',   'DBS',  80),
  (md5('subj-st')::uuid,  md5('fei')::uuid, 'Štatistika',           'STAT', 70)
on conflict do nothing;

insert into public.groups (id, subject_id, name) values
  (md5('grp-ai')::uuid, md5('subj-ai')::uuid, '1AI'),
  (md5('grp-db')::uuid, md5('subj-db')::uuid, '1AI'),
  (md5('grp-st')::uuid, md5('subj-st')::uuid, '1AI')
on conflict do nothing;

insert into public.group_members (group_id, user_id)
select g.id, md5('student' || lpad(n::text, 2, '0'))::uuid
from public.groups g cross join generate_series(1, 30) n
where g.id in (md5('grp-ai')::uuid, md5('grp-db')::uuid, md5('grp-st')::uuid)
on conflict do nothing;

-- ───────────────────────────────────────────── lessons: today −3 … today +3 (Europe/Bratislava)
-- Today: all three subjects. Other days: rotate so the week looks realistic.
with params as (
  select (now() at time zone 'Europe/Bratislava')::date as today
),
subj as (
  select * from (values
    (0, md5('subj-ai')::uuid, md5('grp-ai')::uuid, 'PK6 / B-204', time '09:00',
       array['Úvod do UI','Agenty a prostredia','Neinformované prehľadávanie','Heuristiky',
             'Lokálne prehľadávanie','Hry a minimax','Informované prehľadávanie']),
    (1, md5('subj-db')::uuid, md5('grp-db')::uuid, 'B-112',      time '10:50',
       array['Relačný model','SQL – dotazy','Normalizácia','Indexy','Transakcie','Spojenia tabuliek','Pohľady a triggery']),
    (2, md5('subj-st')::uuid, md5('grp-st')::uuid, 'L-3',        time '13:30',
       array['Popisná štatistika','Pravdepodobnosť','Rozdelenia','Odhady','Testovanie hypotéz','Regresia','Korelácia'])
  ) as t(idx, subject_id, group_id, room, slot, topics)
),
days as (
  select d from generate_series(-3, 3) d
)
insert into public.lessons (id, subject_id, group_id, teacher_id, title, type, starts_at, ends_at, room)
select
  md5('lesson-' || s.idx || '-' || days.d)::uuid,
  s.subject_id,
  s.group_id,
  md5('teacher')::uuid,
  case ((days.d + 3 + s.idx) % 3)
    when 0 then 'Prednáška ' when 1 then 'Cvičenie ' else 'Laboratórium ' end
    || (days.d + 4) || ' – ' || s.topics[days.d + 4],
  (case ((days.d + 3 + s.idx) % 3) when 0 then 'lecture' when 1 then 'seminar' else 'lab' end)::public.lesson_type,
  ((p.today + days.d) + s.slot) at time zone 'Europe/Bratislava',
  ((p.today + days.d) + s.slot + interval '90 minutes') at time zone 'Europe/Bratislava',
  s.room
from subj s cross join days cross join params p
where days.d = 0 or (days.d + s.idx) % 2 = 0
on conflict do nothing;

-- ───────────────────────────────────────────── attendance history for lessons already over
-- Deterministic pseudo-random: most students attend, a few miss, ~3 % excused.
insert into public.attendance (lesson_id, user_id, status, score_pct, rank, source)
select
  l.id,
  gm.user_id,
  case
    when h % 100 < 3  then 'excused'
    when h % 100 < 15 then 'absent'
    else 'present'
  end::public.attendance_status,
  case when h % 100 < 3 then null
       when h % 100 < 15 then (h % 3) * 12
       else 38 + (h % 63) end,
  null,
  'quiz'
from public.lessons l
join public.group_members gm on gm.group_id = l.group_id
cross join lateral (select abs(hashtext(l.id::text || gm.user_id::text)::bigint) as h) x
where l.ends_at < now()
on conflict do nothing;

-- Streaks and badges are computed by triggers from the attendance above. Points normally come from
-- quiz_results; give the history a rough equivalent so the demo shows realistic totals.
update public.gamification g
set points_total = s.present_count * 620
from (
  select user_id, count(*) filter (where status = 'present') as present_count
  from public.attendance group by user_id
) s
where g.user_id = s.user_id;
