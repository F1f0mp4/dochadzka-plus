-- Phase 2 — lesson preparation (T3) and question review (T4).

-- Quiz settings live on the lesson while it is being prepared; a quiz session copies them when it starts.
alter table public.lessons
  add column quiz_settings jsonb not null default
    '{"question_count": 8, "seconds_per_question": 30, "pass_threshold": 0.3,
      "reminder_minutes": 10, "question_types": ["single", "true_false"]}';

alter table public.lessons
  add constraint lessons_quiz_settings_shape check (
    jsonb_typeof(quiz_settings -> 'question_count') = 'number'
    and (quiz_settings ->> 'question_count')::int between 1 and 30
    and jsonb_typeof(quiz_settings -> 'seconds_per_question') = 'number'
    and (quiz_settings ->> 'seconds_per_question')::int between 5 and 300
    and jsonb_typeof(quiz_settings -> 'pass_threshold') = 'number'
    and (quiz_settings ->> 'pass_threshold')::numeric between 0 and 1
  );

-- Teachers may only change preparation fields of their lessons, not move them between teachers/groups.
revoke update on public.lessons from authenticated;
grant update (title, quiz_settings) on public.lessons to authenticated;

-- One current slides file per lesson ("Nahradiť" replaces it).
create unique index lesson_materials_one_slides_per_lesson
  on public.lesson_materials (lesson_id) where kind = 'slides';

-- The server logs AI token usage as the signed-in teacher.
create policy ai_usage_insert_teacher on public.ai_usage for insert to authenticated
  with check (private.is_teacher_of_lesson(lesson_id));

-- Approving questions is blocked while a session is live (same rule as answer keys).
create or replace function private.guard_questions()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.lesson_has_live_session(coalesce(new.lesson_id, old.lesson_id))
     and (select auth.role()) <> 'service_role' then
    raise exception 'Questions are locked while a quiz session is live';
  end if;
  return coalesce(new, old);
end;
$$;

create trigger questions_guard before insert or update or delete on public.questions
  for each row execute function private.guard_questions();
