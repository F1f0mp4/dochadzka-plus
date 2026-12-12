-- Phase 4: student app — gamification (streaks, points, badges), teacher names for students,
-- notification settings, push tokens and a push outbox filled by triggers.

-- ─────────────────────────────────────────────────────────────── profiles
alter table public.profiles add column notifications_enabled boolean not null default true;
grant update (notifications_enabled) on public.profiles to authenticated;

-- Students see the name of the teachers of their own lessons ("Cvičenie · Ing. Kováč").
create or replace function private.is_my_teacher(p_user uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.lessons l
    join public.group_members gm on gm.group_id = l.group_id
    where l.teacher_id = p_user and gm.user_id = (select auth.uid())
  )
$$;
revoke execute on function private.is_my_teacher(uuid) from public, anon;
grant execute on function private.is_my_teacher(uuid) to authenticated;

create policy profiles_select_my_teachers on public.profiles for select to authenticated
  using (role = 'teacher' and private.is_my_teacher(id));

-- ─────────────────────────────────────────────────────────────── gamification
-- Streak: +1 per attended lesson in time order, reset on absence, excused leaves it unchanged
-- (same rule as applyStreak() in packages/shared). Recomputed from the whole history, so teacher
-- overrides of older lessons are reflected too. Badges, once earned, are kept.
create or replace function private.refresh_gamification(p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare
  r record;
  v_current int := 0;
  v_best int := 0;
begin
  for r in
    select a.status from public.attendance a
    join public.lessons l on l.id = a.lesson_id
    where a.user_id = p_user
    order by l.starts_at
  loop
    if r.status = 'present' then
      v_current := v_current + 1;
      v_best := greatest(v_best, v_current);
    elsif r.status = 'absent' then
      v_current := 0;
    end if;
  end loop;

  insert into public.gamification as g (user_id, streak_current, streak_best)
  values (p_user, v_current, v_best)
  on conflict (user_id) do update
    set streak_current = excluded.streak_current,
        streak_best = greatest(g.streak_best, excluded.streak_best);

  if v_best >= 10 then
    insert into public.badges (user_id, badge_key) values (p_user, 'streak_10') on conflict do nothing;
  end if;

  -- Perfect week: a finished week (Mon–Sun, Bratislava time) in which the student has a record for
  -- every lesson of their groups, at least one present and no absence.
  if exists (
    select 1
    from public.lessons l
    join public.group_members gm on gm.group_id = l.group_id and gm.user_id = p_user
    left join public.attendance a on a.lesson_id = l.id and a.user_id = p_user
    group by date_trunc('week', l.starts_at at time zone 'Europe/Bratislava')
    having max(l.ends_at) < now()
       and count(*) = count(a.status)
       and count(*) filter (where a.status = 'absent') = 0
       and count(*) filter (where a.status = 'present') > 0
  ) then
    insert into public.badges (user_id, badge_key) values (p_user, 'perfect_week') on conflict do nothing;
  end if;
end;
$$;

create or replace function private.on_attendance_change()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.refresh_gamification(coalesce(new.user_id, old.user_id));
  return null;
end;
$$;

create trigger attendance_gamification after insert or update of status or delete on public.attendance
  for each row execute function private.on_attendance_change();

-- Points: sum of quiz points, kept as a running total (so seeded history is not wiped out).
create or replace function private.on_quiz_result_change()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := coalesce(new.user_id, old.user_id);
  v_delta int := coalesce(new.points, 0) - coalesce(old.points, 0);
begin
  insert into public.gamification as g (user_id, points_total) values (v_user, greatest(v_delta, 0))
  on conflict (user_id) do update set points_total = greatest(0, g.points_total + v_delta);

  if tg_op <> 'DELETE' then
    if new.rank <= 3 then
      insert into public.badges (user_id, badge_key) values (v_user, 'top3') on conflict do nothing;
    end if;
    if new.total > 0 and new.correct = new.total then
      insert into public.badges (user_id, badge_key) values (v_user, 'perfect_score') on conflict do nothing;
    end if;
  end if;
  return null;
end;
$$;

create trigger quiz_results_gamification after insert or update or delete on public.quiz_results
  for each row execute function private.on_quiz_result_change();

revoke execute on function private.refresh_gamification(uuid), private.on_attendance_change(),
  private.on_quiz_result_change() from public, anon, authenticated;

-- ─────────────────────────────────────────────────────────────── push notifications
-- Expo push tokens, one row per device. Students manage only their own.
create table public.push_tokens (
  token       text primary key check (token ~ '^(Exponent|Expo)PushToken\[[^\]]+\]$'),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  platform    text not null check (platform in ('ios', 'android')),
  updated_at  timestamptz not null default now()
);
create index on public.push_tokens (user_id);
alter table public.push_tokens enable row level security;
create policy push_tokens_own on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Messages to send. Filled only by triggers, read and marked sent only by the server with the
-- secret key (RLS on, no policies). The text is rendered from the i18n files at send time.
create table public.push_outbox (
  id          bigint generated always as identity primary key,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  kind        text not null check (kind in ('quiz_started', 'attendance_low')),
  ref         uuid not null,
  data        jsonb not null default '{}',
  created_at  timestamptz not null default now(),
  sent_at     timestamptz,
  unique (user_id, kind, ref)
);
create index on public.push_outbox (created_at) where sent_at is null;
alter table public.push_outbox enable row level security;
revoke all on public.push_outbox from anon, authenticated;

create or replace function private.enqueue_session_pushes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_lesson public.lessons;
  v_subject public.subjects;
begin
  select * into v_lesson from public.lessons where id = new.lesson_id;
  select * into v_subject from public.subjects where id = v_lesson.subject_id;

  -- Quiz started: everyone in the group who has not joined yet.
  if new.status = 'running' and old.status = 'lobby' then
    insert into public.push_outbox (user_id, kind, ref, data)
    select gm.user_id, 'quiz_started', new.id,
           jsonb_build_object('session_id', new.id, 'subject', v_subject.name)
    from public.group_members gm
    join public.profiles p on p.id = gm.user_id and p.role = 'student' and p.notifications_enabled
    where gm.group_id = v_lesson.group_id
      and not exists (select 1 from public.quiz_participants qp
                      where qp.session_id = new.id and qp.user_id = gm.user_id)
    on conflict do nothing;
  end if;

  -- Attendance confirmed: warn students now under the subject's minimum.
  if new.status = 'confirmed' and old.status <> 'confirmed' then
    insert into public.push_outbox (user_id, kind, ref, data)
    select s.user_id, 'attendance_low', new.id,
           jsonb_build_object('subject', v_subject.name, 'percent', s.pct, 'minimum', v_subject.min_attendance_pct)
    from (
      select a.user_id,
             round(100.0 * count(*) filter (where a.status = 'present')
                   / nullif(count(*) filter (where a.status <> 'excused'), 0))::int as pct
      from public.attendance a
      join public.lessons l on l.id = a.lesson_id
      join public.group_members gm on gm.user_id = a.user_id and gm.group_id = v_lesson.group_id
      where l.subject_id = v_lesson.subject_id
      group by a.user_id
    ) s
    join public.profiles p on p.id = s.user_id and p.notifications_enabled
    where s.pct < v_subject.min_attendance_pct
    on conflict do nothing;
  end if;
  return new;
end;
$$;
revoke execute on function private.enqueue_session_pushes() from public, anon, authenticated;

create trigger quiz_sessions_push after update of status on public.quiz_sessions
  for each row execute function private.enqueue_session_pushes();
