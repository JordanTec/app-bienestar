begin;

alter table public.profiles
  add column username text unique check (username ~ '^[a-z0-9_]{3,32}$'),
  add column active boolean not null default true,
  add column must_change_password boolean not null default false,
  add column record_access_after timestamptz;

-- A patient has one responsible therapist. Disabling access preserves the assignment and history.
alter table public.care_links add constraint care_links_one_therapist unique (patient_id);

create schema if not exists bienestar_private;
revoke all on schema bienestar_private from public, anon, authenticated;
grant usage on schema bienestar_private to authenticated;

create function bienestar_private.can_use_records() returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = (select auth.uid()) and p.active and not p.must_change_password
      and (p.record_access_after is null or exists (
        select 1 from auth.sessions s
        where s.id = (((select auth.jwt()) ->> 'session_id')::uuid)
          and s.user_id = p.id and s.created_at >= p.record_access_after
      ))
  );
$$;

revoke all on function bienestar_private.can_use_records() from public, anon;
grant execute on function bienestar_private.can_use_records() to authenticated;

alter policy therapist_reads_own_assignments on public.care_links
using (therapist_id = (select auth.uid()) and (select bienestar_private.can_use_records()));

alter policy entries_select on public.entries
using (
  (select bienestar_private.can_use_records()) and (
    patient_id = (select auth.uid()) or exists (
      select 1 from public.care_links
      where care_links.therapist_id = (select auth.uid())
        and care_links.patient_id = entries.patient_id
    )
  )
);

alter policy patient_creates_own_entries on public.entries
with check (patient_id = (select auth.uid()) and (select bienestar_private.can_use_records()));

alter policy patient_updates_own_entries on public.entries
using (patient_id = (select auth.uid()) and (select bienestar_private.can_use_records()))
with check (patient_id = (select auth.uid()) and (select bienestar_private.can_use_records()));

create function public.assign_new_patient(
  therapist uuid, patient uuid, username text, display_name text
) returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.profiles
  where id = therapist and role = 'therapist' and active and not must_change_password
  for share;
  if not found then
    raise exception 'Therapist access unavailable';
  end if;
  insert into public.profiles (id, username, display_name, role, must_change_password)
  values (patient, username, display_name, 'patient', true);
  insert into public.care_links (therapist_id, patient_id) values (therapist, patient);
end;
$$;

create function public.deactivate_assigned_patient(therapist uuid, patient uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.profiles
  where id = therapist and role = 'therapist' and active and not must_change_password
  for share;
  if not found then return false; end if;
  update public.profiles p set active = false
  where p.id = patient and exists (
    select 1 from public.care_links l where l.therapist_id = therapist and l.patient_id = patient
  );
  return found;
end;
$$;

create function public.finish_patient_password_setup(patient uuid)
returns boolean
language plpgsql
set search_path = ''
as $$
begin
  update public.profiles
  set must_change_password = false,
      record_access_after = clock_timestamp()
  where id = patient and role = 'patient' and active and must_change_password;
  return found;
end;
$$;

revoke all on function public.finish_patient_password_setup(uuid) from public, anon, authenticated;
grant execute on function public.finish_patient_password_setup(uuid) to service_role;
revoke all on function public.assign_new_patient(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.deactivate_assigned_patient(uuid, uuid) from public, anon, authenticated;
grant execute on function public.assign_new_patient(uuid, uuid, text, text) to service_role;
grant execute on function public.deactivate_assigned_patient(uuid, uuid) to service_role;
grant select, insert, update on public.profiles to service_role;
grant select, insert on public.care_links to service_role;

commit;
