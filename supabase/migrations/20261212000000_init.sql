-- Dochádzka+ — initial schema (Phase 1)
-- Tables from CLAUDE.md §4, Row Level Security on every table.
--
-- Deliberate deviations from the §4 starting point (all for RLS / anti-cheat reasons):
--   * `users`            → `public.profiles` (1:1 with auth.users; avoids confusion with auth.users)
--   * questions.correct_index → `public.question_keys` (RLS is row-level, so the answer key lives in its
--                          own table that nobody can read while a session of that lesson is running)
--   * quiz_sessions.join_code → `public.quiz_session_secrets` (code is shown only on the projector;
--                          students join through a server RPC in Phase 3, never by reading the code)
--   * attendance gets overridden_at + an append-only `attendance_log` (who changed what, when)
--   * extra tables: `ai_usage` (token cost per lesson), `pilot_requests` (landing page form)

-- ─────────────────────────────────────────────────────────────── enums
create type public.user_role         as enum ('student', 'teacher', 'admin');
create type public.app_locale        as enum ('sk', 'en');
create type public.lesson_type       as enum ('lecture', 'seminar', 'lab');
create type public.material_kind     as enum ('slides', 'audio');
create type public.material_status   as enum ('uploaded', 'processing', 'ready', 'failed');
create type public.question_type     as enum ('single', 'true_false');
create type public.question_source   as enum ('slide', 'recording', 'manual');
create type public.difficulty        as enum ('easy', 'medium', 'hard');
create type public.session_status    as enum ('lobby', 'running', 'finished', 'confirmed');
create type public.attendance_status as enum ('present', 'absent', 'excused');
create type public.attendance_source as enum ('quiz', 'override');

-- Helper functions live in a schema that PostgREST does not expose.
create schema if not exists private;

-- ─────────────────────────────────────────────────────────────── tables
create table public.profiles (
  id              uuid primary key references auth.users (id) on delete cascade,
  email           text not null unique,
  full_name       text not null default '',
  role            public.user_role not null default 'student',
  isic_number     text,
  nickname        text check (nickname is null or char_length(nickname) between 2 and 24),
  locale          public.app_locale not null default 'sk',
  show_real_name  boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create table public.faculties (
  id    uuid primary key default gen_random_uuid(),
  name  text not null unique
);

create table public.subjects (
  id                  uuid primary key default gen_random_uuid(),
  faculty_id          uuid not null references public.faculties (id) on delete cascade,
  name                text not null,
  code                text not null,
  min_attendance_pct  smallint not null default 80 check (min_attendance_pct between 0 and 100),
  unique (faculty_id, code)
);

create table public.groups (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  name        text not null,
  unique (subject_id, name)
);

create table public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  user_id   uuid not null references public.profiles (id) on delete cascade,
  primary key (group_id, user_id)
);
create index on public.group_members (user_id);

create table public.lessons (
  id          uuid primary key default gen_random_uuid(),
  subject_id  uuid not null references public.subjects (id) on delete cascade,
  group_id    uuid not null references public.groups (id) on delete cascade,
  teacher_id  uuid not null references public.profiles (id) on delete restrict,
  title       text not null,
  type        public.lesson_type not null,
  starts_at   timestamptz not null,
  ends_at     timestamptz not null,
  room        text not null default '',
  check (ends_at > starts_at)
);
create index on public.lessons (teacher_id, starts_at);
create index on public.lessons (group_id, starts_at);

create table public.lesson_materials (
  id              uuid primary key default gen_random_uuid(),
  lesson_id       uuid not null references public.lessons (id) on delete cascade,
  kind            public.material_kind not null,
  storage_path    text not null,
  extracted_text  jsonb,            -- [{ "ref": "12", "text": "..." }] per slide / per timestamp
  status          public.material_status not null default 'uploaded',
  created_at      timestamptz not null default now(),
  delete_after    timestamptz       -- audio: created_at + 7 days (GDPR job in Phase 5)
);
create index on public.lesson_materials (lesson_id);

create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete cascade,
  type        public.question_type not null default 'single',
  text        text not null,
  options     jsonb not null check (jsonb_typeof(options) = 'array'
                                    and jsonb_array_length(options) between 2 and 4),
  source      public.question_source not null,
  source_ref  text,
  difficulty  public.difficulty not null default 'medium',
  approved    boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);
create index on public.questions (lesson_id, position);

-- The answer key. Separate table so it can be hidden while a quiz runs.
create table public.question_keys (
  question_id    uuid primary key references public.questions (id) on delete cascade,
  correct_index  smallint not null check (correct_index between 0 and 3)
);

create table public.quiz_sessions (
  id          uuid primary key default gen_random_uuid(),
  lesson_id   uuid not null references public.lessons (id) on delete cascade,
  status      public.session_status not null default 'lobby',
  settings    jsonb not null default '{"question_count": 8, "seconds_per_question": 30, "pass_threshold": 0.3}',
  started_at  timestamptz,
  ended_at    timestamptz,
  created_at  timestamptz not null default now()
);
create index on public.quiz_sessions (lesson_id);
-- At most one live (lobby/running) session per lesson.
create unique index quiz_sessions_one_live_per_lesson
  on public.quiz_sessions (lesson_id) where status in ('lobby', 'running');

create table public.quiz_session_secrets (
  session_id   uuid primary key references public.quiz_sessions (id) on delete cascade,
  code_secret  text not null default encode(extensions.gen_random_bytes(16), 'hex')
);

create table public.quiz_participants (
  session_id  uuid not null references public.quiz_sessions (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  device_id   text not null,
  joined_at   timestamptz not null default now(),
  primary key (session_id, user_id)
);
-- Anti-cheat #2: one device can join a session for only one account.
create unique index quiz_participants_one_account_per_device
  on public.quiz_participants (session_id, device_id);

create table public.answers (
  session_id    uuid not null references public.quiz_sessions (id) on delete cascade,
  user_id       uuid not null references public.profiles (id) on delete cascade,
  question_id   uuid not null references public.questions (id) on delete cascade,
  chosen_index  smallint check (chosen_index between 0 and 3),
  is_correct    boolean not null,
  answered_ms   integer not null check (answered_ms >= 0),
  created_at    timestamptz not null default now(),
  primary key (session_id, user_id, question_id)
);

create table public.attendance (
  lesson_id      uuid not null references public.lessons (id) on delete cascade,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  status         public.attendance_status not null,
  score_pct      smallint check (score_pct between 0 and 100),
  rank           integer check (rank >= 1),
  source         public.attendance_source not null default 'quiz',
  overridden_by  uuid references public.profiles (id),
  overridden_at  timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (lesson_id, user_id)
);
create index on public.attendance (user_id);

create table public.attendance_log (
  id          bigint generated always as identity primary key,
  lesson_id   uuid not null,
  user_id     uuid not null,
  old_status  public.attendance_status,
  new_status  public.attendance_status not null,
  source      public.attendance_source not null,
  changed_by  uuid,
  changed_at  timestamptz not null default now()
);
create index on public.attendance_log (lesson_id, user_id);

create table public.gamification (
  user_id         uuid primary key references public.profiles (id) on delete cascade,
  points_total    integer not null default 0,
  streak_current  integer not null default 0,
  streak_best     integer not null default 0
);

create table public.badges (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  badge_key  text not null check (badge_key in ('perfect_week', 'top3', 'perfect_score', 'streak_10')),
  earned_at  timestamptz not null default now(),
  primary key (user_id, badge_key)
);

create table public.ai_usage (
  id             bigint generated always as identity primary key,
  lesson_id      uuid not null references public.lessons (id) on delete cascade,
  model          text not null,
  input_tokens   integer not null default 0,
  output_tokens  integer not null default 0,
  purpose        text not null default 'generate',
  created_at     timestamptz not null default now()
);
create index on public.ai_usage (lesson_id);

create table public.pilot_requests (
  id          bigint generated always as identity primary key,
  name        text not null check (char_length(name) between 2 and 120),
  faculty     text not null check (char_length(faculty) between 2 and 200),
  email       text not null check (char_length(email) <= 200 and email like '%_@_%'),
  message     text not null default '' check (char_length(message) <= 2000),
  created_at  timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────── helper functions
-- SECURITY DEFINER so policies can look across tables without recursive RLS.

create or replace function private.my_role()
returns public.user_role language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = (select auth.uid())
$$;

create or replace function private.is_teacher_of_lesson(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.id = p_lesson and l.teacher_id = (select auth.uid())
  ) or private.my_role() = 'admin'
$$;

create or replace function private.is_teacher_of_session(p_session uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quiz_sessions s
    join public.lessons l on l.id = s.lesson_id
    where s.id = p_session and l.teacher_id = (select auth.uid())
  ) or private.my_role() = 'admin'
$$;

create or replace function private.is_member_of_group(p_group uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.group_members gm
    where gm.group_id = p_group and gm.user_id = (select auth.uid())
  )
$$;

create or replace function private.is_student_of_lesson(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    join public.group_members gm on gm.group_id = l.group_id
    where l.id = p_lesson and gm.user_id = (select auth.uid())
  )
$$;

-- Teacher teaches a group the given user belongs to (to see their students' profiles).
create or replace function private.teaches_user(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    join public.group_members gm on gm.group_id = l.group_id
    where l.teacher_id = (select auth.uid()) and gm.user_id = p_user
  ) or private.my_role() = 'admin'
$$;

-- True while any session for the lesson is live — answer keys are locked then.
create or replace function private.lesson_has_live_session(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quiz_sessions s
    where s.lesson_id = p_lesson and s.status in ('lobby', 'running')
  )
$$;

-- Student took part in a finished session of this lesson (may see the answer review).
create or replace function private.participated_in_finished_session(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quiz_sessions s
    join public.quiz_participants p on p.session_id = s.id
    where s.lesson_id = p_lesson
      and s.status in ('finished', 'confirmed')
      and p.user_id = (select auth.uid())
  )
$$;

-- Student is in a session of this lesson that has started (running or later).
create or replace function private.participates_in_started_session(p_lesson uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.quiz_sessions s
    join public.quiz_participants p on p.session_id = s.id
    where s.lesson_id = p_lesson
      and s.status in ('running', 'finished', 'confirmed')
      and p.user_id = (select auth.uid())
  )
$$;

revoke all on schema private from public;
grant usage on schema private to authenticated, anon;
revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- ─────────────────────────────────────────────────────────────── triggers
-- Create a profile for every new auth user. Role is ALWAYS 'student' here:
-- user metadata is client-controlled, so it must never decide the role.
create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  insert into public.gamification (user_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Attendance: stamp overrides and write the audit log.
create or replace function private.attendance_audit()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := now();
  if new.source = 'override' then
    new.overridden_by := (select auth.uid());
    new.overridden_at := now();
  end if;
  if tg_op = 'INSERT' or old.status is distinct from new.status then
    insert into public.attendance_log (lesson_id, user_id, old_status, new_status, source, changed_by)
    values (new.lesson_id, new.user_id,
            case when tg_op = 'UPDATE' then old.status end,
            new.status, new.source, (select auth.uid()));
  end if;
  return new;
end;
$$;

create trigger attendance_audit before insert or update on public.attendance
  for each row execute function private.attendance_audit();

-- Answer keys are frozen while a session of the lesson is live (no swapping answers mid-quiz).
create or replace function private.guard_question_keys()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_lesson uuid;
begin
  select q.lesson_id into v_lesson from public.questions q
  where q.id = coalesce(new.question_id, old.question_id);
  if v_lesson is not null and private.lesson_has_live_session(v_lesson)
     and (select auth.role()) <> 'service_role' then
    raise exception 'Answer keys are locked while a quiz session is live';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger question_keys_guard before insert or update or delete on public.question_keys
  for each row execute function private.guard_question_keys();

-- Approval rule (decision 2026-12-12): a session cannot start while any question is unapproved.
create or replace function private.guard_session_start()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'running' and (tg_op = 'INSERT' or old.status <> 'running') then
    if not exists (select 1 from public.questions where lesson_id = new.lesson_id) then
      raise exception 'Lesson has no questions';
    end if;
    if exists (select 1 from public.questions where lesson_id = new.lesson_id and not approved) then
      raise exception 'All questions must be approved before the quiz starts';
    end if;
    new.started_at := coalesce(new.started_at, now());
  end if;
  if new.status = 'finished' and (tg_op = 'INSERT' or old.status <> 'finished') then
    new.ended_at := coalesce(new.ended_at, now());
  end if;
  return new;
end;
$$;

create trigger quiz_sessions_guard before insert or update on public.quiz_sessions
  for each row execute function private.guard_session_start();

create or replace function private.create_session_secret()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.quiz_session_secrets (session_id) values (new.id);
  return new;
end;
$$;

create trigger quiz_sessions_secret after insert on public.quiz_sessions
  for each row execute function private.create_session_secret();

-- ─────────────────────────────────────────────────────────────── RLS
alter table public.profiles             enable row level security;
alter table public.faculties            enable row level security;
alter table public.subjects             enable row level security;
alter table public.groups               enable row level security;
alter table public.group_members        enable row level security;
alter table public.lessons              enable row level security;
alter table public.lesson_materials     enable row level security;
alter table public.questions            enable row level security;
alter table public.question_keys        enable row level security;
alter table public.quiz_sessions        enable row level security;
alter table public.quiz_session_secrets enable row level security;
alter table public.quiz_participants    enable row level security;
alter table public.answers              enable row level security;
alter table public.attendance           enable row level security;
alter table public.attendance_log       enable row level security;
alter table public.gamification         enable row level security;
alter table public.badges               enable row level security;
alter table public.ai_usage             enable row level security;
alter table public.pilot_requests       enable row level security;

-- profiles: self, or a teacher of one of the user's groups. Only some columns are user-editable.
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or private.teaches_user(id));
create policy profiles_update_self on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
revoke update on public.profiles from authenticated, anon;
grant update (full_name, nickname, isic_number, locale, show_real_name) on public.profiles to authenticated;

-- catalogue: readable by any signed-in user; writes via service role / admin only.
create policy faculties_select on public.faculties for select to authenticated using (true);
create policy subjects_select  on public.subjects  for select to authenticated using (true);
create policy groups_select    on public.groups    for select to authenticated using (true);

create policy group_members_select on public.group_members for select to authenticated
  using (user_id = (select auth.uid()) or private.teaches_user(user_id));

-- lessons: the teacher of the lesson, or students of its group.
create policy lessons_select on public.lessons for select to authenticated
  using (teacher_id = (select auth.uid())
         or private.is_member_of_group(group_id)
         or private.my_role() = 'admin');
create policy lessons_update_teacher on public.lessons for update to authenticated
  using (teacher_id = (select auth.uid())) with check (teacher_id = (select auth.uid()));

-- lesson materials: teacher only.
create policy materials_all_teacher on public.lesson_materials for all to authenticated
  using (private.is_teacher_of_lesson(lesson_id))
  with check (private.is_teacher_of_lesson(lesson_id));

-- questions: teacher manages; students see approved questions only once a session they joined has started.
create policy questions_all_teacher on public.questions for all to authenticated
  using (private.is_teacher_of_lesson(lesson_id))
  with check (private.is_teacher_of_lesson(lesson_id));
create policy questions_select_student on public.questions for select to authenticated
  using (approved and private.participates_in_started_session(lesson_id));

-- answer keys: teacher when no session is live; students only after a session they took part in finished.
create policy keys_select_teacher on public.question_keys for select to authenticated
  using (exists (select 1 from public.questions q
                 where q.id = question_id
                   and private.is_teacher_of_lesson(q.lesson_id)
                   and not private.lesson_has_live_session(q.lesson_id)));
-- Write policies are split per command: a FOR ALL policy would also grant SELECT during a live quiz.
create policy keys_insert_teacher on public.question_keys for insert to authenticated
  with check (exists (select 1 from public.questions q
                      where q.id = question_id and private.is_teacher_of_lesson(q.lesson_id)));
create policy keys_update_teacher on public.question_keys for update to authenticated
  using (exists (select 1 from public.questions q
                 where q.id = question_id and private.is_teacher_of_lesson(q.lesson_id)))
  with check (exists (select 1 from public.questions q
                      where q.id = question_id and private.is_teacher_of_lesson(q.lesson_id)));
create policy keys_delete_teacher on public.question_keys for delete to authenticated
  using (exists (select 1 from public.questions q
                 where q.id = question_id and private.is_teacher_of_lesson(q.lesson_id)));
create policy keys_select_student_after on public.question_keys for select to authenticated
  using (exists (select 1 from public.questions q
                 where q.id = question_id
                   and private.participated_in_finished_session(q.lesson_id)));

-- quiz sessions: teacher manages; students of the lesson's group can see status (not the join code).
create policy sessions_all_teacher on public.quiz_sessions for all to authenticated
  using (private.is_teacher_of_lesson(lesson_id))
  with check (private.is_teacher_of_lesson(lesson_id));
create policy sessions_select_student on public.quiz_sessions for select to authenticated
  using (private.is_student_of_lesson(lesson_id));

create policy secrets_select_teacher on public.quiz_session_secrets for select to authenticated
  using (private.is_teacher_of_session(session_id));

-- participants: own row, or teacher of the session. Joining happens through a server RPC (Phase 3).
create policy participants_select on public.quiz_participants for select to authenticated
  using (user_id = (select auth.uid()) or private.is_teacher_of_session(session_id));

-- answers: own answers, or teacher of the session. Inserts only via server RPC (is_correct is computed there).
create policy answers_select on public.answers for select to authenticated
  using (user_id = (select auth.uid()) or private.is_teacher_of_session(session_id));

-- attendance: student reads own; teacher of the lesson reads and writes (overrides are audited by trigger).
create policy attendance_select on public.attendance for select to authenticated
  using (user_id = (select auth.uid()) or private.is_teacher_of_lesson(lesson_id));
create policy attendance_insert_teacher on public.attendance for insert to authenticated
  with check (private.is_teacher_of_lesson(lesson_id));
create policy attendance_update_teacher on public.attendance for update to authenticated
  using (private.is_teacher_of_lesson(lesson_id))
  with check (private.is_teacher_of_lesson(lesson_id));

create policy attendance_log_select on public.attendance_log for select to authenticated
  using (private.is_teacher_of_lesson(lesson_id));

-- gamification and badges: own rows only; written by the server.
create policy gamification_select on public.gamification for select to authenticated
  using (user_id = (select auth.uid()) or private.teaches_user(user_id));
create policy badges_select on public.badges for select to authenticated
  using (user_id = (select auth.uid()) or private.teaches_user(user_id));

create policy ai_usage_select on public.ai_usage for select to authenticated
  using (private.is_teacher_of_lesson(lesson_id));

-- pilot requests: anyone may submit, nobody but the service role may read.
create policy pilot_insert on public.pilot_requests for insert to anon, authenticated
  with check (true);
grant insert on public.pilot_requests to anon;

-- ─────────────────────────────────────────────────────────────── realtime
alter publication supabase_realtime add table public.quiz_sessions, public.quiz_participants;

-- ─────────────────────────────────────────────────────────────── storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('slides', 'slides', false, 52428800,
   array['application/pdf', 'application/vnd.openxmlformats-officedocument.presentationml.presentation']),
  ('audio', 'audio', false, 209715200,
   array['audio/webm', 'audio/ogg', 'audio/mpeg', 'audio/mp4', 'audio/wav'])
on conflict (id) do nothing;

-- Object path convention: <lesson_id>/<file>. Only the lesson's teacher can touch it.
-- Compares as text so a non-UUID folder name simply fails the check instead of raising a cast error.
create or replace function private.is_teacher_of_lesson_path(p_name text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    where l.id::text = (storage.foldername(p_name))[1]
      and (l.teacher_id = (select auth.uid()) or private.my_role() = 'admin')
  )
$$;
revoke all on function private.is_teacher_of_lesson_path(text) from public;
grant execute on function private.is_teacher_of_lesson_path(text) to authenticated;

create policy lesson_files_teacher on storage.objects for all to authenticated
  using (bucket_id in ('slides', 'audio') and private.is_teacher_of_lesson_path(name))
  with check (bucket_id in ('slides', 'audio') and private.is_teacher_of_lesson_path(name));
