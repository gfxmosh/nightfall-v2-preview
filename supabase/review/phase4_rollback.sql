-- Destructive to Phase 4 geometry and color assignments. Export them first.
-- Restores pre-migration policy behavior without changing any legacy row values.
begin;
set local lock_timeout = '5s';

drop trigger register_observation_color on public.observations;
drop trigger guard_observation_boundary on public.observations;
drop policy phase4_anon_observation_insert on public.observations;
drop policy phase4_anon_observation_update on public.observations;
drop policy phase4_anon_observation_delete on public.observations;
drop policy phase4_anon_photo_insert on storage.objects;
drop policy phase4_anon_photo_update on storage.objects;
drop policy phase4_anon_photo_delete on storage.objects;
drop policy phase4_photo_delete on storage.objects;
drop policy phase4_photo_update on storage.objects;
drop policy phase4_photo_insert on storage.objects;
drop policy phase4_membership_delete on public.research_members;
drop policy phase4_membership_update on public.research_members;
drop policy phase4_membership_insert on public.research_members;
drop policy phase4_observation_delete on public.observations;
drop policy phase4_observation_update on public.observations;
drop policy phase4_observation_insert on public.observations;

alter table public.observations drop constraint observations_boundary_pair,
  drop column geometry, drop column geometry_type;
drop function public.guard_observation_boundary();
drop function public.register_observation_color();
drop function public.allocate_observation_color(uuid);
drop function public.valid_observation_boundary(jsonb);
drop table public.observation_researcher_colors;

notify pgrst, 'reload schema';
commit;
