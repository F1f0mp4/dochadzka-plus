-- Phase 3 — live quiz: session state machine, rotating join code, server-scored answers, results.
--
-- Timing is server-driven. Every state read (teacher, projector or student) first "ticks" the
-- session: when the question's deadline (+1 s grace) has passed, or every participant has answered,
-- it moves to the next question or finishes. All writes students make go through the RPCs below.

-- ─────────────────────────────────────────────────────────────── columns and tables
alter table public.quiz_sessions
  add column question_ids         uuid[] not null default '{}',
  add column current_index        integer not null default -1,
  add column question_deadline    timestamptz,
  add column paused_remaining_ms  integer,          -- not null while paused
  add column show_podium          boolean not null default false,
  add column results_ready        boolean not null default false;

-- Per-student result of one session, written by the teacher's server when the quiz ends
-- (scoring and ranking live in packages/shared).
create table public.quiz_results (
  session_id  uuid not null references public.quiz_sessions (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  correct     integer not null check (correct >= 0),
  total       integer not null check (total >= 0),
  score_pct   smallint not null check (score_pct between 0 and 100),
  points      integer not null check (points >= 0),
  total_ms    integer not null check (total_ms >= 0),
  rank        integer not null check (rank >= 1),
  passed      boolean not null,
  primary key (session_id, user_id)
);

-- Anti-cheat #2: the same device tried to join one session for two accounts.
create table public.device_flags (
  id             bigint generated always as identity primary key,
  session_id     uuid not null references public.quiz_sessions (id) on delete cascade,
  device_id      text not null,
  user_id        uuid not null references public.profiles (id) on delete cascade,
  other_user_id  uuid not null references public.profiles (id) on delete cascade,
  created_at     timestamptz not null default now()
);
create index on public.device_flags (session_id);

-- Failed join attempts, to rate-limit guessing of the 6-digit code.
create table public.join_attempts (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  created_at  timestamptz not null default now()
);
create index on public.join_attempts (user_id, created_at);

alter table public.quiz_results  enable row level security;
alter table public.device_flags  enable row level security;
alter table public.join_attempts enable row level security;   -- no policies: RPC only

create policy results_select on public.quiz_results for select to authenticated
  using (user_id = (select auth.uid()) or private.is_teacher_of_session(session_id));
create policy results_write_teacher on public.quiz_results for all to authenticated
  using (private.is_teacher_of_session(session_id))
  with check (private.is_teacher_of_session(session_id));
create policy device_flags_select on public.device_flags for select to authenticated
  using (private.is_teacher_of_session(session_id));

alter publication supabase_realtime add table public.quiz_results;

-- ─────────────────────────────────────────────────────────────── helpers (owner-only)
-- 6-digit code for a 30-second window, derived from the session secret (anti-cheat #1).
create or replace function private.session_code(p_secret text, p_window bigint)
returns text language sql immutable set search_path = '' as $$
  select lpad(((('x' || lpad(substr(md5(p_secret || ':' || p_window), 1, 12), 16, '0'))::bit(64)::bigint)
               % 1000000)::text, 6, '0')
$$;

create or replace function private.code_window(p_at timestamptz default now())
returns bigint language sql stable set search_path = '' as $$
  select floor(extract(epoch from p_at) / 30)::bigint
$$;

-- The question a student sees at position p_index (anti-cheat #3: per-student order).
create or replace function private.question_at(p_session uuid, p_user uuid, p_index integer)
returns uuid language sql stable security definer set search_path = '' as $$
  select q from public.quiz_sessions s, unnest(s.question_ids) q
  where s.id = p_session
  order by md5(p_session::text || p_user::text || q::text)
  offset greatest(p_index, 0) limit 1
$$;

-- Per-student option order: display_index → original_index (true/false keeps its order).
create or replace function private.option_order(p_session uuid, p_user uuid, p_question uuid)
returns table (display_index integer, original_index integer)
language sql stable security definer set search_path = '' as $$
  select (row_number() over (order by
            case when q.type = 'true_false' then lpad(o.ord::text, 3, '0')
                 else md5(p_session::text || p_user::text || p_question::text || o.ord::text) end) - 1)::int,
         (o.ord - 1)::int
  from public.questions q, jsonb_array_elements_text(q.options) with ordinality o (txt, ord)
  where q.id = p_question
$$;

-- Advance the session if the current question is over. Idempotent; row-locked against races.
create or replace function private.tick_session(p_session uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  v_total int;
  v_participants int;
  v_answered int;
begin
  select * into s from public.quiz_sessions where id = p_session for update;
  if not found or s.status <> 'running' or s.paused_remaining_ms is not null then
    return;
  end if;
  v_total := coalesce(array_length(s.question_ids, 1), 0);

  if now() < s.question_deadline + interval '1 second' then
    select count(*) into v_participants from public.quiz_participants where session_id = p_session;
    select count(*) into v_answered
    from public.quiz_participants p
    where p.session_id = p_session
      and exists (select 1 from public.answers a
                  where a.session_id = p_session and a.user_id = p.user_id
                    and a.question_id = private.question_at(p_session, p.user_id, s.current_index));
    if v_participants = 0 or v_answered < v_participants then
      return;
    end if;
  end if;

  if s.current_index + 1 >= v_total then
    update public.quiz_sessions set status = 'finished', question_deadline = null where id = p_session;
  else
    update public.quiz_sessions
    set current_index = s.current_index + 1,
        question_deadline = now() + make_interval(secs => (s.settings ->> 'seconds_per_question')::int)
    where id = p_session;
  end if;
end;
$$;

revoke all on function private.session_code(text, bigint), private.code_window(timestamptz),
  private.question_at(uuid, uuid, integer), private.option_order(uuid, uuid, uuid),
  private.tick_session(uuid) from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────── teacher RPCs
-- Create (or return) the lesson's live session in the lobby. Questions are frozen at this point.
create or replace function public.open_quiz_session(p_lesson uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_settings jsonb;
  v_ids uuid[];
begin
  if not private.is_teacher_of_lesson(p_lesson) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select id into v_id from public.quiz_sessions
  where lesson_id = p_lesson and status in ('lobby', 'running');
  if found then
    return v_id;
  end if;
  if exists (select 1 from public.questions where lesson_id = p_lesson and not approved) then
    raise exception 'unapproved_questions';
  end if;

  select quiz_settings into v_settings from public.lessons where id = p_lesson;
  select array_agg(id order by position, created_at) into v_ids
  from (select id, position, created_at from public.questions
        where lesson_id = p_lesson and approved
        order by position, created_at
        limit (v_settings ->> 'question_count')::int) q;
  if v_ids is null then
    raise exception 'no_questions';
  end if;

  insert into public.quiz_sessions (lesson_id, settings, question_ids)
  values (p_lesson,
          jsonb_build_object(
            'question_count', array_length(v_ids, 1),
            'seconds_per_question', (v_settings ->> 'seconds_per_question')::int,
            'pass_threshold', (v_settings ->> 'pass_threshold')::numeric,
            'show_real_names', false),
          v_ids)
  returning id into v_id;
  return v_id;
end;
$$;

-- start | pause | resume | next | finish | podium | names_on | names_off | confirm
create or replace function public.control_quiz_session(p_session uuid, p_action text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  v_sec int;
begin
  if not private.is_teacher_of_session(p_session) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  select * into s from public.quiz_sessions where id = p_session for update;
  v_sec := (s.settings ->> 'seconds_per_question')::int;

  case p_action
    when 'start' then
      if s.status <> 'lobby' then return; end if;
      update public.quiz_sessions
      set status = 'running', current_index = 0,
          question_deadline = now() + make_interval(secs => v_sec)
      where id = p_session;
    when 'pause' then
      if s.status <> 'running' or s.paused_remaining_ms is not null then return; end if;
      update public.quiz_sessions
      set paused_remaining_ms = greatest(0, (extract(epoch from (s.question_deadline - now())) * 1000)::int)
      where id = p_session;
    when 'resume' then
      if s.status <> 'running' or s.paused_remaining_ms is null then return; end if;
      update public.quiz_sessions
      set question_deadline = now() + make_interval(secs => s.paused_remaining_ms / 1000.0),
          paused_remaining_ms = null
      where id = p_session;
    when 'next' then
      if s.status <> 'running' then return; end if;
      update public.quiz_sessions
      set question_deadline = now() - interval '2 seconds', paused_remaining_ms = null
      where id = p_session;
      perform private.tick_session(p_session);
    when 'finish' then
      if s.status not in ('lobby', 'running') then return; end if;
      update public.quiz_sessions
      set status = 'finished', question_deadline = null, paused_remaining_ms = null
      where id = p_session;
    when 'podium' then
      update public.quiz_sessions set show_podium = true where id = p_session;
    when 'names_on', 'names_off' then
      update public.quiz_sessions
      set settings = settings || jsonb_build_object('show_real_names', p_action = 'names_on')
      where id = p_session;
    when 'confirm' then
      if s.status <> 'finished' or not s.results_ready then
        raise exception 'results_not_ready';
      end if;
      update public.quiz_sessions set status = 'confirmed' where id = p_session;
    else
      raise exception 'unknown_action';
  end case;
end;
$$;

-- Everything the teacher's live page and the projector need, in one call (polled ~1 s).
create or replace function public.teacher_session_state(p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  s public.quiz_sessions;
  v_secret text;
  v_window bigint := private.code_window();
  v_result jsonb;
begin
  if not private.is_teacher_of_session(p_session) then
    raise exception 'not_allowed' using errcode = '42501';
  end if;
  perform private.tick_session(p_session);
  select * into s from public.quiz_sessions where id = p_session;
  select code_secret into v_secret from public.quiz_session_secrets where session_id = p_session;

  select jsonb_build_object(
    'id', s.id,
    'lesson_id', s.lesson_id,
    'status', s.status,
    'settings', s.settings,
    'current_index', s.current_index,
    'total', coalesce(array_length(s.question_ids, 1), 0),
    'question_deadline', s.question_deadline,
    'paused_remaining_ms', s.paused_remaining_ms,
    'show_podium', s.show_podium,
    'results_ready', s.results_ready,
    'server_now', now(),
    'code', case when s.status in ('lobby', 'running') then private.session_code(v_secret, v_window) end,
    'code_expires_at', to_timestamp((v_window + 1) * 30),
    'group_size', (select count(*) from public.group_members gm
                   join public.lessons l on l.group_id = gm.group_id where l.id = s.lesson_id),
    'participants', coalesce((
      select jsonb_agg(jsonb_build_object(
               'user_id', p.user_id, 'full_name', pr.full_name, 'nickname', pr.nickname,
               'joined_at', p.joined_at,
               'answered_current', exists (
                 select 1 from public.answers a
                 where a.session_id = s.id and a.user_id = p.user_id
                   and a.question_id = private.question_at(s.id, p.user_id, s.current_index)))
             order by p.joined_at)
      from public.quiz_participants p join public.profiles pr on pr.id = p.user_id
      where p.session_id = s.id), '[]'::jsonb),
    'per_question', coalesce((
      select jsonb_agg(jsonb_build_object(
               'question_id', q.id, 'position', q.ord - 1,
               'answered', (select count(*) from public.answers a where a.session_id = s.id and a.question_id = q.id),
               'correct', (select count(*) from public.answers a
                           where a.session_id = s.id and a.question_id = q.id and a.is_correct))
             order by q.ord)
      from unnest(s.question_ids) with ordinality q (id, ord)), '[]'::jsonb),
    'flags', (select count(*) from public.device_flags f where f.session_id = s.id)
  ) into v_result;
  return v_result;
end;
$$;

-- ─────────────────────────────────────────────────────────────── student RPCs
-- Join with the code from the projector. Returns {session_id} or {error}.
create or replace function public.join_quiz(p_code text, p_device text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  v_code text := regexp_replace(coalesce(p_code, ''), '\D', '', 'g');
  v_window bigint := private.code_window();
  v_session uuid;
  v_existing record;
  v_other uuid;
begin
  if v_uid is null then
    return jsonb_build_object('error', 'not_signed_in');
  end if;
  if p_device is null or length(p_device) not between 8 and 200 then
    return jsonb_build_object('error', 'invalid_device');
  end if;
  if (select count(*) from public.join_attempts
      where user_id = v_uid and created_at > now() - interval '1 minute') >= 10 then
    return jsonb_build_object('error', 'rate_limited');
  end if;

  -- Only live sessions of lessons the student belongs to; current or previous code window.
  select s.id into v_session
  from public.quiz_sessions s
  join public.quiz_session_secrets sec on sec.session_id = s.id
  join public.lessons l on l.id = s.lesson_id
  join public.group_members gm on gm.group_id = l.group_id and gm.user_id = v_uid
  where s.status in ('lobby', 'running')
    and v_code in (private.session_code(sec.code_secret, v_window),
                   private.session_code(sec.code_secret, v_window - 1))
  limit 1;

  if v_session is null then
    insert into public.join_attempts (user_id) values (v_uid);
    return jsonb_build_object('error', 'invalid_code');
  end if;

  select * into v_existing from public.quiz_participants where session_id = v_session and user_id = v_uid;
  if found then
    if v_existing.device_id <> p_device then
      return jsonb_build_object('error', 'other_device');
    end if;
    return jsonb_build_object('session_id', v_session);
  end if;

  select user_id into v_other from public.quiz_participants where session_id = v_session and device_id = p_device;
  if found then
    insert into public.device_flags (session_id, device_id, user_id, other_user_id)
    values (v_session, p_device, v_uid, v_other);
    return jsonb_build_object('error', 'device_in_use');
  end if;

  insert into public.quiz_participants (session_id, user_id, device_id) values (v_session, v_uid, p_device);
  return jsonb_build_object('session_id', v_session);
end;
$$;

-- The student's view of the session: status, timer and (while running) their current question.
create or replace function public.student_quiz_state(p_session uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  s public.quiz_sessions;
  v_qid uuid;
  v_question jsonb;
  v_answered boolean := false;
begin
  if not exists (select 1 from public.quiz_participants where session_id = p_session and user_id = v_uid) then
    raise exception 'not_participant' using errcode = '42501';
  end if;
  perform private.tick_session(p_session);
  select * into s from public.quiz_sessions where id = p_session;

  if s.status = 'running' and s.paused_remaining_ms is null then
    v_qid := private.question_at(p_session, v_uid, s.current_index);
    v_answered := exists (select 1 from public.answers
                          where session_id = p_session and user_id = v_uid and question_id = v_qid);
    select jsonb_build_object(
             'id', q.id, 'type', q.type, 'text', q.text, 'source', q.source, 'source_ref', q.source_ref,
             'options', (select jsonb_agg(q.options ->> oo.original_index order by oo.display_index)
                         from private.option_order(p_session, v_uid, q.id) oo))
      into v_question
    from public.questions q where q.id = v_qid;
  end if;

  return jsonb_build_object(
    'id', s.id,
    'lesson_id', s.lesson_id,
    'status', s.status,
    'current_index', s.current_index,
    'total', coalesce(array_length(s.question_ids, 1), 0),
    'seconds_per_question', (s.settings ->> 'seconds_per_question')::int,
    'question_deadline', s.question_deadline,
    'paused', s.paused_remaining_ms is not null,
    'results_ready', s.results_ready,
    'server_now', now(),
    'answered', v_answered,
    'participants', (select count(*) from public.quiz_participants where session_id = p_session),
    'question', v_question);
end;
$$;

-- Submit the answer to the student's current question. Correctness is computed here, never sent back.
create or replace function public.submit_answer(p_session uuid, p_question uuid, p_choice integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_uid uuid := (select auth.uid());
  s public.quiz_sessions;
  v_original int;
  v_correct boolean;
  v_sec int;
  v_ms int;
begin
  if not exists (select 1 from public.quiz_participants where session_id = p_session and user_id = v_uid) then
    return jsonb_build_object('error', 'not_participant');
  end if;
  select * into s from public.quiz_sessions where id = p_session;
  if s.status <> 'running' or s.paused_remaining_ms is not null then
    return jsonb_build_object('error', 'not_running');
  end if;
  if now() > s.question_deadline + interval '1 second' then
    return jsonb_build_object('error', 'too_late');
  end if;
  if private.question_at(p_session, v_uid, s.current_index) is distinct from p_question then
    return jsonb_build_object('error', 'wrong_question');
  end if;

  select oo.original_index into v_original
  from private.option_order(p_session, v_uid, p_question) oo where oo.display_index = p_choice;
  if v_original is null then
    return jsonb_build_object('error', 'invalid_choice');
  end if;

  select k.correct_index = v_original into v_correct from public.question_keys k where k.question_id = p_question;
  v_sec := (s.settings ->> 'seconds_per_question')::int;
  v_ms := least(v_sec * 1000,
                greatest(0, v_sec * 1000 - (extract(epoch from (s.question_deadline - now())) * 1000)::int));

  insert into public.answers (session_id, user_id, question_id, chosen_index, is_correct, answered_ms)
  values (p_session, v_uid, p_question, v_original, coalesce(v_correct, false), v_ms)
  on conflict do nothing;
  if not found then
    return jsonb_build_object('error', 'already_answered');
  end if;

  perform private.tick_session(p_session);
  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.open_quiz_session(uuid), public.control_quiz_session(uuid, text),
  public.teacher_session_state(uuid), public.join_quiz(text, text),
  public.student_quiz_state(uuid), public.submit_answer(uuid, uuid, integer) from public, anon;
grant execute on function public.open_quiz_session(uuid), public.control_quiz_session(uuid, text),
  public.teacher_session_state(uuid), public.join_quiz(text, text),
  public.student_quiz_state(uuid), public.submit_answer(uuid, uuid, integer) to authenticated;
