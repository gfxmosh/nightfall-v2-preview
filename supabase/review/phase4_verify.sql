-- Read-only postflight. Run the preflight script again for the full policy diff.
begin read only;

select count(*) as observation_count,
       count(*) filter (where geometry is null and geometry_type is null) as legacy_or_point_count,
       count(*) filter (where geometry is not null) as area_count,
       count(*) filter (where (geometry is null) <> (geometry_type is null)
          or (geometry is not null and not public.valid_observation_boundary(geometry))) as invalid_pair_count,
       md5(coalesce(string_agg(md5((to_jsonb(o) - 'geometry' - 'geometry_type')::text),'' order by o.id),'')) as v11_content_fingerprint
from public.observations o;

select count(*) as author_colors, count(distinct color) as unique_colors
from public.observation_researcher_colors;
select count(distinct o.user_id) as authors_missing_colors
from public.observations o left join public.observation_researcher_colors c on c.researcher_id = o.user_id
where o.user_id is not null and c.researcher_id is null;
select count(*) as membership_count from public.research_members;
select count(*) as photo_object_count from storage.objects where bucket_id = 'observation-photos';

select schemaname, tablename, policyname, permissive, cmd
from pg_policies where policyname like 'phase4\_%' or policyname = 'Read colors for visible observations'
order by schemaname, tablename, policyname;

set local role anon;
select count(*) as observations_visible_to_anon from public.observations;
select count(*) as colors_visible_to_anon from public.observation_researcher_colors;

rollback;
