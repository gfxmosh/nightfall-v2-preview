-- Read-only. Run as a project administrator and keep the results private.
-- Returns one row with one JSONB column, report.
with scoped_tables(schema_name, table_name) as (
  values ('public','observations'), ('public','research_members'),
    ('public','observation_researcher_colors'), ('storage','objects'), ('storage','buckets')
),
tables as (
  select c.oid, n.nspname as schema_name, c.relname as table_name,
         c.relrowsecurity as rls_enabled, c.relforcerowsecurity as rls_forced
  from pg_class c
  join pg_namespace n on n.oid = c.relnamespace
  join scoped_tables t on (t.schema_name, t.table_name) = (n.nspname, c.relname)
),
table_rls as (
  select schema_name, table_name, rls_enabled, rls_forced from tables
),
columns as (
  select c.table_schema, c.table_name, c.ordinal_position, c.column_name,
         c.data_type, c.udt_name, c.is_nullable, c.column_default
  from information_schema.columns c
  join scoped_tables t on (t.schema_name, t.table_name) = (c.table_schema, c.table_name)
),
policies as (
  select p.schemaname, p.tablename, p.policyname, p.permissive, p.roles, p.cmd, p.qual, p.with_check
  from pg_policies p
  join scoped_tables t on (t.schema_name, t.table_name) = (p.schemaname, p.tablename)
),
table_grants as (
  select p.table_schema, p.table_name, p.grantee, p.privilege_type, p.is_grantable
  from information_schema.table_privileges p
  join scoped_tables t on (t.schema_name, t.table_name) = (p.table_schema, p.table_name)
),
column_grants as (
  select p.table_schema, p.table_name, p.column_name, p.grantee, p.privilege_type
  from information_schema.column_privileges p
  join scoped_tables t on (t.schema_name, t.table_name) = (p.table_schema, p.table_name)
  where p.grantee in ('anon', 'authenticated', 'PUBLIC')
),
constraints as (
  select t.schema_name, t.table_name, c.conname, pg_get_constraintdef(c.oid) as definition
  from pg_constraint c join tables t on t.oid = c.conrelid
),
triggers as (
  select t.schema_name, t.table_name, g.tgname, pg_get_triggerdef(g.oid) as definition
  from pg_trigger g join tables t on t.oid = g.tgrelid
  where not g.tgisinternal
),
security_definer_functions as (
  select p.oid::regprocedure::text as public_definer_function,
         has_function_privilege('anon', p.oid, 'EXECUTE') as anon_execute,
         has_function_privilege('authenticated', p.oid, 'EXECUTE') as authenticated_execute
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and p.prosecdef and p.prokind = 'f'
),
storage_buckets as (
  select id, public, file_size_limit, allowed_mime_types
  from storage.buckets where id = 'observation-photos'
),
observation_counts as (
  select count(*) as observation_count, count(photo_url) as rows_with_legacy_photo_field,
         count(photo_urls) as rows_with_multi_photo_field,
         md5(coalesce(string_agg(md5(to_jsonb(o)::text), '' order by o.id), '')) as v11_content_fingerprint
  from public.observations o
)
select jsonb_build_object(
  'tables', coalesce((select jsonb_agg(t order by t.schema_name, t.table_name) from table_rls t), '[]'::jsonb),
  'columns', coalesce((select jsonb_agg(c order by c.table_schema, c.table_name, c.ordinal_position) from columns c), '[]'::jsonb),
  'policies', coalesce((select jsonb_agg(p order by p.schemaname, p.tablename, p.policyname) from policies p), '[]'::jsonb),
  'table_grants', coalesce((select jsonb_agg(g order by g.table_schema, g.table_name, g.grantee, g.privilege_type) from table_grants g), '[]'::jsonb),
  'column_grants', coalesce((select jsonb_agg(g order by g.table_schema, g.table_name, g.column_name, g.grantee, g.privilege_type) from column_grants g), '[]'::jsonb),
  'constraints', coalesce((select jsonb_agg(c order by c.schema_name, c.table_name, c.conname) from constraints c), '[]'::jsonb),
  'triggers', coalesce((select jsonb_agg(t order by t.schema_name, t.table_name, t.tgname) from triggers t), '[]'::jsonb),
  'security_definer_functions', coalesce((select jsonb_agg(f order by f.public_definer_function) from security_definer_functions f), '[]'::jsonb),
  'storage_buckets', coalesce((select jsonb_agg(b order by b.id) from storage_buckets b), '[]'::jsonb),
  'observations', (select to_jsonb(o) from observation_counts o),
  'membership_count', (select count(*) from public.research_members),
  'photo_object_count', (select count(*) from storage.objects where bucket_id = 'observation-photos')
) as report;
