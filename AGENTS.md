# Nightlife Urban Explorer development guidelines

## Branch and release

- Do V2 work on `develop-v2`. Keep the V2 foundation off `main` and out of the live deployment until the project owner requests a release.
- Preserve the checked-in research snapshot and existing Supabase data, storage, access policies and schema during frontend migration. Keep certificate validation enabled.
- Run `npm run typecheck` and `npm run build` before handing off frontend changes. Smoke-test public access, map layers and affected researcher workflows. Use authorized test accounts and test data for operations that write to Supabase.

## Design system

- Build feature UI in React and strict TypeScript. Keep product components in `src/components`, shared shadcn/ui primitives in `src/components/ui`, reusable hooks in `src/hooks`, and framework-independent helpers in `src/lib`.
- Start with the official shadcn/ui primitives. Compose them in product components and use Lucide React for icons. Keep the primitive sources close to upstream and record any local adaptations.
- Define reusable colors, typography, spacing, border sizes and radii in `src/styles.css`. Use semantic Tailwind utilities such as `bg-background`, `text-foreground`, `border-border` and `rounded-md`. Provide matching dark and light tokens for any new semantic color.
- Keep controls usable by keyboard and screen reader. Provide accessible names for icon-only controls, preserve visible focus, and verify contrast and mobile layouts in both themes. Keep map semantics recognizable across themes.

## Incremental migration

- The static `index.html` is the existing app and the Vite entry point. Vite adds the React mount and builds the same page with the checked-in snapshot under `data/`. Keep the static page usable as long as the existing Pages workflow serves it directly.
- Migrate one feature at a time. Preserve MapLibre/OpenFreeMap attribution, map layers and data fallback, public observation reads, researcher permissions, authentication and photo storage. Keep Supabase permissions authoritative.
- Keep Tailwind Preflight disabled while the legacy page shares the DOM. Scope compatibility styles to the elements they affect.
