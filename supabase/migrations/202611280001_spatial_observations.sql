-- Review against the actual project grants and pg_policies before applying.
-- Additive: existing observations remain points, with their coordinates intact.
begin;

set local lock_timeout = '5s';

do $$
begin
  if exists (
    select 1 from pg_class where oid in (
      'public.observations'::regclass, 'public.research_members'::regclass, 'storage.objects'::regclass
    ) and not relrowsecurity
  ) then
    raise exception 'Enable and review existing RLS before applying this migration';
  end if;
end
$$;

alter table public.observations
  add column geometry jsonb,
  add column geometry_type text;

create function public.valid_observation_boundary(boundary jsonb)
returns boolean
language plpgsql
immutable
strict
set search_path = pg_catalog
as $$
declare
  ring jsonb;
  vertex jsonb;
  previous jsonb;
  signed_area numeric := 0;
begin
  if jsonb_typeof(boundary) <> 'object'
     or boundary->>'type' is distinct from 'Polygon'
     or jsonb_typeof(boundary->'coordinates') is distinct from 'array' then
    return false;
  end if;
  if jsonb_array_length(boundary->'coordinates') <> 1
     or jsonb_typeof(boundary->'coordinates'->0) is distinct from 'array' then
    return false;
  end if;
  ring := boundary->'coordinates'->0;
  if jsonb_array_length(ring) not between 4 and 2049
     or ring->0 is distinct from ring->(jsonb_array_length(ring) - 1) then
    return false;
  end if;
  for vertex in select v from jsonb_array_elements(ring) as vertices(v) loop
    if jsonb_typeof(vertex) <> 'array' then return false; end if;
    if jsonb_array_length(vertex) <> 2
       or jsonb_typeof(vertex->0) is distinct from 'number'
       or jsonb_typeof(vertex->1) is distinct from 'number' then return false; end if;
    if (vertex->>0)::numeric not between -180 and 180
       or (vertex->>1)::numeric not between -85.051129 and 85.051129 then return false; end if;
    if previous is not null then
      signed_area := signed_area + (previous->>0)::numeric * (vertex->>1)::numeric
                                - (vertex->>0)::numeric * (previous->>1)::numeric;
    end if;
    previous := vertex;
  end loop;
  if signed_area = 0 then return false; end if;

  -- The closing coordinate is excluded from the distinct-vertex check.
  if (select count(distinct v) from jsonb_array_elements(ring - (jsonb_array_length(ring) - 1)) as vertices(v))
     <> jsonb_array_length(ring) - 1 then
    return false;
  end if;

  -- Check adjacent reversals and non-adjacent crossings, touches and overlaps.
  return not exists (
    with vertices as (
      select ordinal, point((v->>0)::double precision, (v->>1)::double precision) as p
      from jsonb_array_elements(ring) with ordinality as coords(v, ordinal)
    ), edges as materialized (
      select ordinal, p as a, lead(p) over (order by ordinal) as b from vertices
    )
    select 1 from edges x join edges y on x.ordinal < y.ordinal
    where x.b is not null and y.b is not null
      and box(x.a, x.b) && box(y.a, y.b)
      and case
        when y.ordinal = x.ordinal + 1 then x.a <@ lseg(y.a, y.b) or y.b <@ lseg(x.a, x.b)
        when x.ordinal = 1 and y.ordinal = jsonb_array_length(ring) - 1
          then x.b <@ lseg(y.a, y.b) or y.a <@ lseg(x.a, x.b)
        else lseg(x.a, x.b) ?# lseg(y.a, y.b)
          or x.a <@ lseg(y.a, y.b) or x.b <@ lseg(y.a, y.b)
          or y.a <@ lseg(x.a, x.b) or y.b <@ lseg(x.a, x.b)
      end
  );
end
$$;

alter table public.observations add constraint observations_boundary_pair check (
  (geometry is null and geometry_type is null)
  or (geometry is not null and geometry_type is not null
      and geometry_type in ('freehand', 'polygon', 'rectangle', 'circle')
      and public.valid_observation_boundary(geometry))
);

-- Restrictive policies intersect with existing permissive policies.
-- Public SELECT and all policies for other buckets are left as configured.
create policy phase4_observation_insert on public.observations
as restrictive for insert to authenticated
with check (user_id = (select auth.uid())
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher'));
create policy phase4_anon_observation_insert on public.observations
as restrictive for insert to anon with check (false);
create policy phase4_observation_update on public.observations
as restrictive for update to authenticated
using (user_id = (select auth.uid())
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher'))
with check (user_id = (select auth.uid())
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher'));
create policy phase4_anon_observation_update on public.observations
as restrictive for update to anon using (false) with check (false);
create policy phase4_observation_delete on public.observations
as restrictive for delete to authenticated
using (user_id = (select auth.uid())
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher'));
create policy phase4_anon_observation_delete on public.observations
as restrictive for delete to anon using (false);

-- Membership grants are administered outside the public application.
create policy phase4_membership_insert on public.research_members
as restrictive for insert to anon, authenticated with check (false);
create policy phase4_membership_update on public.research_members
as restrictive for update to anon, authenticated using (false) with check (false);
create policy phase4_membership_delete on public.research_members
as restrictive for delete to anon, authenticated using (false);

create policy phase4_photo_insert on storage.objects
as restrictive for insert to authenticated
with check (bucket_id <> 'observation-photos' or (
  split_part(name, '/', 1) = (select auth.uid())::text
  and position('/' in name) > 0
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher')
));
create policy phase4_anon_photo_insert on storage.objects
as restrictive for insert to anon with check (bucket_id <> 'observation-photos');
create policy phase4_photo_update on storage.objects
as restrictive for update to authenticated
using (bucket_id <> 'observation-photos' or (
  split_part(name, '/', 1) = (select auth.uid())::text
  and position('/' in name) > 0
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher')
))
with check (bucket_id <> 'observation-photos' or (
  split_part(name, '/', 1) = (select auth.uid())::text
  and position('/' in name) > 0
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher')
));
create policy phase4_anon_photo_update on storage.objects
as restrictive for update to anon using (bucket_id <> 'observation-photos') with check (bucket_id <> 'observation-photos');
create policy phase4_photo_delete on storage.objects
as restrictive for delete to authenticated
using (bucket_id <> 'observation-photos' or (
  split_part(name, '/', 1) = (select auth.uid())::text
  and position('/' in name) > 0
  and exists (select 1 from public.research_members m where m.user_id = (select auth.uid()) and m.role = 'researcher')
));
create policy phase4_anon_photo_delete on storage.objects
as restrictive for delete to anon using (bucket_id <> 'observation-photos');

-- Existing observation and storage policies remain authoritative. This guard
-- adds a requirement only when spatial fields or a spatial row's owner change.
create function public.guard_observation_boundary()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $$
begin
  if tg_op = 'INSERT' then
    if new.geometry is null and new.geometry_type is null then return new; end if;
  else
    if old.geometry is not distinct from new.geometry
       and old.geometry_type is not distinct from new.geometry_type
       and (old.user_id is not distinct from new.user_id or old.geometry is null) then
      return new;
    end if;
    if old.user_id is distinct from new.user_id then
      raise exception 'Spatial observation ownership cannot be changed in this operation'
        using errcode = '42501';
    end if;
  end if;
  if auth.uid() is null or new.user_id is distinct from auth.uid() or not exists (
    select 1 from public.research_members m where m.user_id = auth.uid() and m.role = 'researcher'
  ) then
    raise exception 'Only the owning researcher may write a boundary' using errcode = '42501';
  end if;
  return new;
end
$$;

create trigger guard_observation_boundary
before insert or update of geometry, geometry_type, user_id on public.observations
for each row execute function public.guard_observation_boundary();

-- Public mapping exposes only identifiers on observation rows and map colors.
-- Email, names and membership roles stay in their existing private tables.
create table public.observation_researcher_colors (
  researcher_id uuid primary key,
  color text not null unique check (color ~ '^#[0-9a-f]{6}$')
);
alter table public.observation_researcher_colors enable row level security;
revoke all on public.observation_researcher_colors from public, anon, authenticated;
grant select on public.observation_researcher_colors to anon, authenticated;
create policy "Read colors for visible observations" on public.observation_researcher_colors
for select to anon, authenticated
using (exists (select 1 from public.observations o where o.user_id = observation_researcher_colors.researcher_id));

create function public.allocate_observation_color(researcher uuid)
returns void
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  palette text[] := array['#1565c0','#ab2a48','#167350','#713bb0','#9c4d05','#087985',
    '#b52d82','#3f6c10','#893812','#4a589e','#9b5600','#654f19','#277a65','#682d58'];
  candidate text;
  attempt integer := 0;
begin
  if researcher is null then return; end if;
  perform pg_advisory_xact_lock(918213, 3);
  if exists (select 1 from public.observation_researcher_colors c where c.researcher_id = researcher) then
    return;
  end if;
  loop
    candidate := case when attempt < cardinality(palette) then palette[attempt + 1]
      else '#' || substr(md5(researcher::text || ':' || attempt::text), 1, 6) end;
    insert into public.observation_researcher_colors values (researcher, candidate) on conflict do nothing;
    if found then return; end if;
    attempt := attempt + 1;
  end loop;
end
$$;

create function public.register_observation_color()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog
as $$
begin
  perform public.allocate_observation_color(new.user_id);
  return new;
end
$$;

revoke all on function public.allocate_observation_color(uuid) from public, anon, authenticated;
revoke all on function public.register_observation_color() from public, anon, authenticated;

select public.allocate_observation_color(researcher_id)
from (select distinct user_id as researcher_id from public.observations where user_id is not null order by user_id) as researchers;

create trigger register_observation_color
after insert or update of user_id on public.observations
for each row execute function public.register_observation_color();

notify pgrst, 'reload schema';
commit;
