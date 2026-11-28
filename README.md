# nightfall-urban-explorer

## V2 frontend foundation

Use Node.js 22.12+ (or a supported later LTS) and npm from the repository root.

```sh
npm ci
npm run dev
npm run typecheck
npm run build
npm run preview
```

Vite mounts the V2 dashboard around the existing explorer and packages the original map snapshot in `dist/data/`. The dashboard uses the existing map and research workflows through a compatibility adapter. The light/dark switch stores the visitor's choice locally. Dark is the default. The static entry point remains available for the current Pages workflow.

The official shadcn/ui New York components were imported from upstream commit `0e5b2e621a9ee4cf6a604bbe6c5c0d5b70561eb4` with project-local import paths. See `components.json` for aliases and `AGENTS.md` for development guidelines.

## Spatial observations (Phase 3)

The dashboard keeps the sidebar focused on layers, study controls and filters. Observations appear in the floating carousel. Use the card title to focus its location and **View details** to see the full field record. Click an area to find its card. At an overlap, click again to cycle through the areas. Point-only records retain their original coordinates and appear in the carousel.

Researchers can draw a new boundary or open their own legacy record and choose **Draw area for this point**. Trace the area in one stroke with a mouse or finger, release to close it, then adjust the handles and choose **Confirm Area**. Existing polygons, rectangles and circles remain editable. The existing form handles research fields and multiple photo uploads. Persisted colors are public map metadata. Researchers without a public display name appear under a stable alias.

[Review-only SQL migration](supabase/migrations/202611280001_spatial_observations.sql) adds nullable geometry and a read-only public researcher color mapping. The migration has not been applied. See the [Phase 4 operator runbook](supabase/review/PHASE4_RUNBOOK.md) for preflight, backups, staging, verification and rollback. Before rollout, a database administrator should compare the existing observation, membership and storage policies and grants with the migration on a staging copy. The dashboard can read legacy records and draw drafts before rollout. Saving a boundary requires the migration. No historical boundaries are generated.
