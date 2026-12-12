-- Phase 5: voice recording in T3. A recording is stored as parts (one lesson_materials row of kind
-- 'audio' per part, a few minutes each), transcribed on the server. Audio is deleted 7 days after
-- upload (GDPR); the transcript text is kept for question generation.

-- After the audio file is deleted the row stays (with its transcript), so the path becomes optional.
alter table public.lesson_materials alter column storage_path drop not null;
alter table public.lesson_materials add column audio_deleted_at timestamptz;

-- Audio parts: extracted_text = { offsetSec, durationSec, chunks: [{ ref: "mm:ss", text }] }.
alter table public.lesson_materials
  add constraint lesson_materials_audio_shape check (
    kind <> 'audio' or extracted_text is null or (
      jsonb_typeof(extracted_text -> 'offsetSec') = 'number'
      and jsonb_typeof(extracted_text -> 'durationSec') = 'number'
      and jsonb_typeof(extracted_text -> 'chunks') = 'array'
    )
  );

-- The 7-day deadline is set by the database, not the client, and only the server (secret key) can
-- move it. Slides never expire.
create or replace function private.audio_retention()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.kind = 'audio' then
    if tg_op = 'INSERT' then
      new.delete_after := now() + interval '7 days';
    elsif (select auth.role()) is distinct from 'service_role' then
      new.delete_after := old.delete_after;
      new.audio_deleted_at := old.audio_deleted_at;
    end if;
  else
    new.delete_after := null;
  end if;
  return new;
end;
$$;

create trigger lesson_materials_audio_retention before insert or update on public.lesson_materials
  for each row execute function private.audio_retention();

create index lesson_materials_audio_due on public.lesson_materials (delete_after)
  where kind = 'audio' and storage_path is not null;
