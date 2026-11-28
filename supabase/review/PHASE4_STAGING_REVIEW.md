# Phase 4 preflight review and staging plan

Evidence comes from the supplied Supabase preflight export and the proposed migration on `develop-v2`. This is a point-in-time review. Production was neither queried directly nor changed during this review.

## Baseline and compatibility

- The report shows six observations, six rows with non-null `photo_urls` (`text[]`), zero with non-null `photo_url`, six objects in `observation-photos`, and one membership. These counts do not establish the number of Auth accounts, the number of distinct photo references, or whether every reference resolves. Retain the supplied V1.1 fingerprint for comparison on a faithful restore.
- Both owner columns are UUIDs. Observations reference memberships, which reference Auth users with `ON DELETE CASCADE` on the membership link. Preserve the UUID relationships in the clone. Use disposable accounts for deletion tests. The role constraint allows `researcher` and `professor`; the current write policies and migration reserve normal writes for researchers.
- The reported schema has neither geometry column nor the color table. The migration adds nullable geometry fields and a separate color table. It leaves legacy rows and coordinates intact, preserves table-level SELECT and researcher write grants, and adds no Storage grants. Existing points can have latitudes through ±90°, while new boundaries are limited to Web Mercator latitudes and 2,048 distinct vertices. Null geometry keeps existing points compatible.
- Current observation and photo INSERT/DELETE policies already require researcher ownership. The new restrictive policies add defense in depth and retain those permissive policies as prerequisites. The bucket has no permissive UPDATE policy in the report. Continue using upload/delete rather than assuming replacement or move is enabled.

## Security findings and staging gates

| Finding | Required decision or check |
| --- | --- |
| The public observation SELECT policy is unconditional for both app roles. The member SELECT policy does not narrow it. Public readers can see all rows and table-readable fields, including owner UUIDs, notes, coordinates, and future boundaries. | Confirm that all six existing records and future submitted fields are intended for public release. A private or moderated workflow requires an explicit publication model and a separate policy review. Color visibility follows observation visibility. |
| `observation-photos` is public. The owner-only Storage SELECT policy governs metadata access and does not make public object URLs private. The bucket reports no bucket-specific MIME allowlist or size limit. | Verify that all existing photos are approved for public access. Compare Storage-level limits with the app’s JPEG, PNG and WebP 5 MiB rule. If server enforcement is required, test a separately approved bucket configuration using disposable objects and keep existing images accessible. |
| Storage table grants are broad for both app roles, while the exported RLS policies restrict effective access. The exported RLS is enabled and not forced. | Test through real app sessions, including negative authorization checks. Review privileged roles, Storage service access, writable views and RPCs separately. Confirm the migration leaves unrelated bucket behavior intact. |
| The report shows that both app roles have EXECUTE on `public.rls_auto_enable()`, a security-definer routine. Its definition, owner, search path and event-trigger attachment are outside this export. | Verify its signature, definition and event-trigger wiring privately before deciding whether execute rights need narrowing. The export alone does not establish a callable bypass. Inspect the migration’s new definer routines and confirm neither app role can execute the color allocator or registration helper directly. |

For read-only inspection of the existing routine, run this as the staging administrator and keep the output private.

```sql
select p.oid::regprocedure::text as routine, p.prorettype::regtype::text as return_type,
       pg_get_userbyid(p.proowner) as owner, p.proconfig, pg_get_functiondef(p.oid) as definition,
       e.evtname, e.evtevent, e.evtenabled
from pg_proc p
join pg_namespace n on n.oid = p.pronamespace
left join pg_event_trigger e on e.evtfoid = p.oid
where n.nspname = 'public' and p.proname = 'rls_auto_enable';
```

## Staging sequence

1. Restore the database to an isolated staging project with Auth, membership and observation relationships intact. Restore photo object bytes separately and compare object paths and, where available, checksums. Run [preflight](phase4_preflight.sql) before changing any references. Compare counts and the V1.1 fingerprint to the attached baseline if the restore is from that snapshot. Reconcile every photo reference against the restored objects. Record Auth and membership counts separately.
2. The staging app accepts photo URLs from its configured Supabase origin. For cloned galleries, map copied references to their staging-origin equivalents **on staging only**, after checking the corresponding objects exist. Keep the original references in the backup and record a second V1.1 fingerprint immediately before migration. Configure the local staging build and confirm Auth, REST and Storage point to staging. Follow the [operator runbook](PHASE4_RUNBOOK.md).
3. Apply the proposed migration **only on staging**, then run [verification](phase4_verify.sql) and rerun preflight before browser writes. Expect six observations and six photo objects on an unchanged clone, matching pre-migration observation fingerprint and account/membership counts, zero initial areas or invalid pairs, and one distinct color per observed author. Confirm the existing policies remain and 15 restrictive policies were added.
4. Use disposable researcher A, researcher B, professor, authenticated non-member and anonymous sessions. Verify public visibility matches the publication decision, researcher-only own-row insert/update/delete, no owner transfer, membership changes denied to app roles, and photo upload/delete restricted to the authenticated researcher's folder. Verify professor and non-member write denials, anonymous photo/read behavior, and whether an unrelated test bucket behaves as it did before. Exercise actual browser sessions and API responses rather than relying on an administrator SQL Editor session.
5. Save a freehand area with two disposable photos, reload and verify geometry and stable researcher color in the map and carousel. Edit the boundary without altering photos, convert a disposable legacy point while preserving coordinates, delete one disposable photo, and reload to verify the remaining image and geometry. Exercise rejection of malformed, self-intersecting and oversized rings, an interrupted upload, and reference/object reconciliation. Recheck untouched clones and their galleries.
6. Export staging geometry and color data and rehearse [rollback](phase4_rollback.sql). Verify legacy rows, coordinates, accounts and photo objects survive. Treat unexplained integrity differences, unexpected permissions, and unresolved publication or storage decisions as blockers to production approval.

Staging execution remains pending. No migration, merge or deployment was performed during this review.
