# Phase 4 synthetic staging validation

Use a new, isolated Supabase project. Keep this project separate from production. Use disposable observations, photographs and accounts throughout. The production export informed the schema and policies, while fixture rows and object paths are synthetic.

## Configure hosted staging

1. In the Supabase dashboard select **New project** and create a dedicated staging project. Confirm its project reference before opening **SQL Editor**. In a fresh query, run [the staging baseline](phase4_staging_baseline.sql) once. It creates the two V1.1 application tables and the public observation-photo bucket. The bucket includes a 5 MiB limit and JPEG, PNG and WebP MIME allowlist for staging.
2. Under **Authentication → Users → Add user → Create new user**, create four distinct disposable accounts. Use synthetic email addresses and distinct passwords, and enable automatic confirmation for these test accounts. Copy each user's UUID from the Users list. Leave the fourth account without a membership. In **SQL Editor**, replace the three UUID placeholders and run:

   ```sql
   insert into public.research_members (user_id, display_name, role)
   values
     ('<RESEARCHER-A-UUID>'::uuid, 'Synthetic researcher A', 'researcher'),
     ('<RESEARCHER-B-UUID>'::uuid, 'Synthetic researcher B', 'researcher'),
     ('<PROFESSOR-UUID>'::uuid, 'Synthetic professor', 'professor');
   ```

3. Seed a disposable legacy point, replacing the researcher A UUID.

   ```sql
   insert into public.observations
     (user_id, site_name, observed_at, latitude, longitude, moving_people, stationary_people, notes)
   values
     ('<RESEARCHER-A-UUID>'::uuid, 'Synthetic staging point', now(), 52.5200, 13.4050, 0, 0, 'Disposable fixture')
   returning id;
   ```

4. Run [preflight](phase4_preflight.sql). Expect one observation, three memberships and zero photo objects. Record the fingerprint. Run `select count(*) as test_accounts from auth.users;` and expect four accounts for a fresh project. In a new SQL Editor query run the full [Phase 4 migration](../migrations/202611280001_spatial_observations.sql) once. Run [verification](phase4_verify.sql) immediately, before any app writes. Confirm the same fingerprint, counts and accounts, one author color, zero initial areas and zero invalid geometry pairs.
5. Follow **Run a staging preview** in the [operator runbook](PHASE4_RUNBOOK.md). Use the new project's HTTPS URL and publishable key in `.env.staging.local`, then run `npm run build -- --mode staging` and `npm run preview`. In browser DevTools confirm Auth, REST and Storage all target the staging project reference.
6. In a researcher A session, draw and save a new area with two disposable photos. Reload and check the map, carousel, researcher color and both images. Edit the area and convert the synthetic legacy point. Confirm the original coordinates remain intact. Delete one disposable photo and keep the other attached. In a signed-out private window verify the observations and retained photo load without login, and confirm account email and membership data are unavailable. Verify forbidden writes with researcher B, professor, non-member and anonymous sessions, including cross-owner observation changes, photo path operations and role changes. The SQL Editor administrator role cannot substitute for these sessions.
7. Rehearse [rollback](phase4_rollback.sql) on this staging project. Use the count and fingerprint of the remaining synthetic data at the time of rollback as your reference. Export synthetic geometry and colors if needed for comparison. Verify that the rollback removes the spatial fields, colors and Phase 4 rules while preserving observations, coordinate values, remaining photo objects, Auth users and legacy policies.

## Local validation and remaining coverage

- Isolated PostgreSQL fixture checks exercise schema compatibility, geometry, color assignment, account-table and membership permissions, public observation reads, researcher ownership, other roles, photo metadata policies and rollback.
- The staging-mode browser fixture runs against intercepted synthetic Auth, REST and Storage responses. This exercises app behavior. Hosted Supabase Auth sessions, PostgREST enforcement and public delivery or deletion of actual object bytes still require the hosted staging checks above.

### Results on develop-v2

| Check | Result |
| --- | --- |
| Staging-mode build and typecheck | Passed. Browser fixture used a dedicated placeholder project origin. |
| Preflight → migration → verification | Passed in the PostgreSQL fixture. Legacy fingerprint matched immediately after migration. |
| Geometry and colors | Passed. Crossed boundaries were rejected. Legacy conversion kept coordinates. Colors remained stable and distinct for the tested researchers. |
| Public access and account privacy | Passed in the SQL and signed-out browser fixtures. The browser loaded observation data and a synthetic photo with no write controls or account details. |
| Researcher permissions | Passed in SQL for anonymous, two researchers, professor and non-member roles. Cross-owner writes and membership changes were denied. |
| Photo management | Passed for SQL object-path permissions and the simulated browser workflow for two uploads, gallery sync, single-photo deletion and retaining the other photo during boundary edit. |
| Rollback | Passed in SQL. The legacy fingerprint, policies, remaining object metadata, memberships and synthetic Auth rows were preserved. |
| Hosted Auth, REST and Storage | Pending. No isolated hosted project was configured for this run. |
