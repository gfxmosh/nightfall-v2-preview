# V2.0 Phase 4 Supabase runbook

The Phase 4 files are prepared for review. Production was queried only through the existing public read API. It returned the V1.1 coordinate and photo fields, rejected the geometry fields as absent, denied anonymous membership reads, and exposed neither the color table nor the private policy catalog.

## Schema and authorization

| Relation | Additions |
| --- | --- |
| `public.observations` | Nullable `geometry jsonb` containing one closed GeoJSON Polygon ring in longitude/latitude order. Nullable `geometry_type text` containing `freehand`, `polygon`, `rectangle`, or `circle`. A check constraint validates both together. |
| `public.observation_researcher_colors` | `researcher_id uuid` primary key and unique `color text` constrained to lowercase hex RGB. The migration assigns colors to existing observation authors and registers new authors on insert. |

The migration does not modify V1.1 row values. Existing observations start with a null geometry pair and retain their coordinates and photo references. New area saves retain a representative coordinate for old clients. Converting or adjusting an existing observation preserves the original coordinate. Color reads follow observation visibility. Name, membership, and account data stay in their existing tables.

The new restrictive policies intersect with existing grants and permissive policies. Public observation reads continue to follow existing SELECT policies. Treat only the currently public V1.1 observations as published unless inspection identifies a separate publication model. If any unpublished rows are visible to the public, pause and review that exposure before applying this migration. The app role requires a valid researcher membership and ownership for observation mutations. Photo mutations in `observation-photos` require the researcher's own UUID folder. Other storage buckets retain their existing policy behavior. Anonymous and signed-in app users cannot write membership assignments. The migration grants no new observation or storage access. Administrator operations outside these roles and existing routines that bypass RLS require separate review.

The database rejects unpaired fields, invalid coordinate ranges, open or zero-area rings, repeated vertices, crossings, touching nonadjacent segments, and adjacent backtracking. The limit is 2,048 distinct vertices. A shape label records the editing tool and does not replace the coordinates. Storage operations and observation writes use separate services. If a photo deletion removes the object but the reference update fails, reopen the gallery, verify the object state and reconcile the reference before retrying further writes. Avoid simultaneous photo edits to the same observation from multiple sessions during live testing.

## Backup and operator review

1. In the intended Supabase project, open **SQL Editor → New query**. Copy and run [phase4_preflight.sql](phase4_preflight.sql). Save the results privately. Verify RLS is enabled and that `observations.user_id` and `research_members.user_id` are UUIDs. Check membership uniqueness, visibility of one's own membership, existing grants on the observations table, bucket configuration, and owner-folder conventions for existing photos. A public bucket serves objects to anyone with their URL. If unpublished media exists, review its storage exposure before applying.
2. Compare SELECT and write policies with the expected public and researcher behavior. Review writable views, accessible security-definer RPCs, role inheritance, and any maintenance or delegated workflows that depend on elevated access. Inspect definitions privately where applicable. Resolve any conflicts before continuing. If existing privileges are column-scoped, confirm the new fields are readable and writable through the existing intended roles before approving rollout. This migration does not broaden those grants.
3. Record the latest restorable database backup or PITR timestamp under **Database → Backups**. Ensure the backup includes `auth`, `public`, and Storage metadata and verify the restore procedure on an isolated project. Separately back up the actual `observation-photos` objects with their paths and verify a sample restore. Supabase database backups alone do not contain uploaded object bytes. Keep backups, exports, and connection credentials in operator-controlled storage.
4. Rehearse on an isolated Supabase staging project restored from the intended baseline, using separate test accounts and test photos. Record the preflight observation fingerprint and counts immediately before applying. Use a window without concurrent writes when comparing counts.

## Apply in SQL Editor after approval

1. Confirm the dashboard project name and project reference. In **SQL Editor → New query**, paste the entire [reviewed migration](../migrations/202611280001_spatial_observations.sql), from `begin` through `commit`. Select **Run** once. Do not run fragments or rerun a successful migration. If any statement errors, roll back if necessary and inspect before retrying. The migration is transactional and sets a five-second lock timeout.
2. In a fresh query, paste and run [phase4_verify.sql](phase4_verify.sql). Expect the original observation fingerprint, membership count, and photo count to match before any new writes. Expect zero areas immediately after a first migration, zero invalid geometry pairs, zero authors missing colors, and matching total and unique assigned colors. Compare anonymous counts against the approved SELECT scope. Run the preflight policy query again and confirm the 15 `phase4_` restrictive policies are present and the existing policies remain.
3. Run the live checklist below through a local preview of `develop-v2` configured for the approved test project. SQL Editor normally runs with elevated privileges. Use separate real browser sessions for authorization checks. Keep passwords and privileged keys out of chat and version control.

## Rollback

- A failed transaction can be discarded with `ROLLBACK;` if the SQL session still has an open transaction. Confirm neither geometry column nor the color table was created.
- For a committed migration, pause spatial writes. Take a fresh backup. Export `select id, geometry, geometry_type from public.observations where geometry is not null;` and `select researcher_id, color from public.observation_researcher_colors;` into secure storage. Retain the corresponding observation IDs and the object backup. Confirm the pre-Phase 4 policies would be safe to restore before removing the restrictive guards.
- In **SQL Editor → New query**, paste and run [phase4_rollback.sql](phase4_rollback.sql) only after approval. It removes Phase 4 geometry and assigned colors, including new ones. It preserves current rows, coordinates, photo references, accounts, and object bytes. New observations remain as points. Do not restore a full backup over newer production data to undo this schema change. If a full disaster recovery restore is required, rehearse on an isolated project and reconcile later writes separately.
- Re-run preflight and compare with the original schema and policies. Confirm public point browsing and authorized V1.1 writes in staging. Keep the exported geometry and color assignments for a separately reviewed restore.

## Run a staging preview

From the repository root, create the gitignored `.env.staging.local` file with the staging project URL and its browser publishable key from **Project Settings → API Keys**. Use only the `sb_publishable_` key.

```dotenv
VITE_SUPABASE_URL=https://YOUR-STAGING-REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_YOUR_STAGING_KEY
```

Run `npm run build -- --mode staging` and then `npm run preview`. The staging build requires both values. Confirm in the browser's Network panel that Auth, REST, and Storage requests go to staging before making test writes. A normal build continues to use the existing project configuration unless explicit environment overrides are present.

## Live checklist

- Open a signed-out session. Check published rows, legacy coordinates, carousel selection, map focus, and public galleries. Verify no write controls and that direct anonymous insert, update, and delete requests cannot change rows or objects.
- Sign in as researcher A. Draw and save a validated freehand area with two test photos. Reload and verify exact shape, coordinate, photos, stable color, and map/carousel synchronization.
- Change the boundary and save. Confirm the same row updates and the photos remain. Convert a staging legacy point and confirm its original coordinate and photo references remain.
- Delete one photo and reload. Confirm the other photo, observation, and geometry remain. Verify the removed object is unavailable after CDN cache expiry. Exercise owner-only whole-observation deletion using a disposable row.
- Sign in as researcher B and as a non-researcher. Check against researcher A's disposable data. Verify direct cross-owner observation writes and storage writes cannot change anything. Verify membership cannot be self-assigned. Confirm authorized writes still work in the unrelated Storage buckets used by the project.
- Exercise an invalid boundary and a failed or interrupted upload. Verify the form reports the failure and no partial observation is visible. After an unconfirmed save, refresh and reconcile database and storage state before retrying.
