-- Teacher waitlist. Anyone signing in to the teacher web app without the teacher role gets a
-- request row here. An admin approves it by ticking `approved` (Supabase Table Editor), which
-- makes the account a teacher; unticking it makes the account a student again.
-- Students who only use the mobile app never get a row.

create table public.teacher_requests (
  user_id      uuid primary key references public.profiles (id) on delete cascade,
  email        text not null,
  full_name    text not null,
  requested_at timestamptz not null default now(),
  approved     boolean not null default false,
  approved_at  timestamptz
);
create index on public.teacher_requests (requested_at) where not approved;
comment on table public.teacher_requests is
  'Teacher waitlist: tick "approved" to make the account a teacher.';

alter table public.teacher_requests enable row level security;
revoke all on public.teacher_requests from anon, authenticated;
grant select on public.teacher_requests to authenticated;
create policy teacher_requests_own on public.teacher_requests
  for select to authenticated using (user_id = (select auth.uid()));
-- Only the dashboard / server (RLS-bypassing roles) can approve.

-- Join the waitlist (idempotent). Teachers and admins never get a row.
create or replace function public.request_teacher_access()
returns void language plpgsql security definer set search_path = '' as $$
declare v_profile public.profiles;
begin
  select * into v_profile from public.profiles where id = (select auth.uid());
  if v_profile.id is null or v_profile.role <> 'student' then return; end if;
  insert into public.teacher_requests (user_id, email, full_name)
  values (v_profile.id, v_profile.email, v_profile.full_name)
  on conflict (user_id) do nothing;
end;
$$;
revoke all on function public.request_teacher_access() from public, anon;
grant execute on function public.request_teacher_access() to authenticated;

-- The checkbox decides the role.
create or replace function private.apply_teacher_request()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.approved and not old.approved then
    new.approved_at := now();
    update public.profiles set role = 'teacher' where id = new.user_id and role = 'student';
  elsif old.approved and not new.approved then
    new.approved_at := null;
    update public.profiles set role = 'student' where id = new.user_id and role = 'teacher';
  end if;
  return new;
end;
$$;
create trigger teacher_requests_apply
  before update of approved on public.teacher_requests
  for each row execute function private.apply_teacher_request();
