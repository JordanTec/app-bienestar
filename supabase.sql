begin;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 120),
  role text not null check (role in ('patient', 'therapist')),
  unique (id, role)
);

create table public.care_links (
  therapist_id uuid not null,
  patient_id uuid not null,
  therapist_role text not null default 'therapist' check (therapist_role = 'therapist'),
  patient_role text not null default 'patient' check (patient_role = 'patient'),
  primary key (therapist_id, patient_id),
  foreign key (therapist_id, therapist_role) references public.profiles(id, role) on delete cascade,
  foreign key (patient_id, patient_role) references public.profiles(id, role) on delete cascade
);
create index care_links_patient_idx on public.care_links (patient_id);

create table public.entries (
  patient_id uuid not null,
  patient_role text not null default 'patient' check (patient_role = 'patient'),
  entry_date date not null check (entry_date between date '1900-01-01' and date '9999-12-31'),
  level smallint not null check (level between 1 and 5),
  note text not null default '' check (char_length(note) <= 4000),
  primary key (patient_id, entry_date),
  foreign key (patient_id, patient_role) references public.profiles(id, role) on delete cascade
);

alter table public.profiles enable row level security;
alter table public.care_links enable row level security;
alter table public.entries enable row level security;

revoke all on table public.profiles, public.care_links, public.entries from public, anon, authenticated;
grant select on table public.profiles, public.care_links, public.entries to authenticated;
grant insert (patient_id, entry_date, level, note), update (patient_id, entry_date, level, note)
  on table public.entries to authenticated;

create policy therapist_reads_own_assignments on public.care_links
for select to authenticated using (therapist_id = (select auth.uid()));

create policy profiles_select on public.profiles
for select to authenticated using (
  id = (select auth.uid()) or exists (
    select 1 from public.care_links
    where care_links.therapist_id = (select auth.uid()) and care_links.patient_id = profiles.id
  )
);

create policy entries_select on public.entries
for select to authenticated using (
  patient_id = (select auth.uid()) or exists (
    select 1 from public.care_links
    where care_links.therapist_id = (select auth.uid()) and care_links.patient_id = entries.patient_id
  )
);

create policy patient_creates_own_entries on public.entries
for insert to authenticated with check (patient_id = (select auth.uid()));

create policy patient_updates_own_entries on public.entries
for update to authenticated using (patient_id = (select auth.uid()))
with check (patient_id = (select auth.uid()));

commit;
