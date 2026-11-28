-- Synthetic staging only. Run in a new Supabase project with no application tables.
begin;

create table public.research_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  role text not null check (role in ('researcher', 'professor'))
);

create table public.observations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.research_members(user_id),
  site_name text not null,
  observed_at timestamptz not null,
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  moving_people integer not null check (moving_people >= 0),
  stationary_people integer not null check (stationary_people >= 0),
  light_intensity numeric check (light_intensity >= 0),
  weather text,
  notes text,
  photo_url text,
  created_at timestamptz not null default now(),
  photo_urls text[]
);

alter table public.research_members enable row level security;
alter table public.observations enable row level security;
revoke all on public.observations, public.research_members from public, anon, authenticated;
grant select on public.observations to anon, authenticated;
grant insert, update, delete on public.observations to authenticated;
grant select on public.research_members to authenticated;

create policy "Read own membership" on public.research_members for select to authenticated
using (user_id = auth.uid());
create policy "Public can read observations" on public.observations for select to anon, authenticated
using (true);
create policy "Researchers add observations" on public.observations for insert to authenticated
with check (user_id = auth.uid() and exists (
  select 1 from public.research_members where user_id = auth.uid() and role = 'researcher'
));
create policy "Researchers edit own observations" on public.observations for update to authenticated
using (user_id = auth.uid() and exists (
  select 1 from public.research_members where user_id = auth.uid() and role = 'researcher'
))
with check (user_id = auth.uid());
create policy "Researchers delete own observations" on public.observations for delete to authenticated
using (user_id = auth.uid() and exists (
  select 1 from public.research_members where user_id = auth.uid() and role = 'researcher'
));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('observation-photos', 'observation-photos', true, 5242880, array['image/jpeg','image/png','image/webp']);

create policy "Researchers read own photo objects" on storage.objects for select to authenticated
using (bucket_id = 'observation-photos' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "Researchers upload photos" on storage.objects for insert to authenticated
with check (bucket_id = 'observation-photos' and (storage.foldername(name))[1] = auth.uid()::text and exists (
  select 1 from public.research_members where user_id = auth.uid() and role = 'researcher'
));
create policy "Researchers delete own photos" on storage.objects for delete to authenticated
using (bucket_id = 'observation-photos' and (storage.foldername(name))[1] = auth.uid()::text and exists (
  select 1 from public.research_members where user_id = auth.uid() and role = 'researcher'
));

notify pgrst, 'reload schema';
commit;
