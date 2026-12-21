# Frontend Agent Instructions

## Purpose

This project owns the app shell, public marketing pages, logged-in experience, custom API docs UI, and feature interactions.

## Default Agent Mode

Use `UI Steward` for layout, responsiveness, and interaction quality.
Use `Feature Builder` for feature work.
Use `Docs Keeper` for API docs and developer-facing content.

## Coding Rules

- Keep route-level pages focused on orchestration and presentation, with shared behavior in services when appropriate.
- Prefer clear UX states: loading, empty, error, success.
- Preserve the established design system tokens and global style conventions.
- If component-local styles become large or repeatedly hit Angular style budget limits, move stable styles into global styles.
- Keep authenticated app-shell behavior consistent across logged-in routes.

## Integration Rules

- If auth state or routing behavior changes, verify both public and logged-in shells.
- If a feature depends on backend response shape, update the UI and the docs together when that feature is client-facing.
- If a new public page is introduced, add navigation intentionally instead of leaving it orphaned.

## Learned Constraints

- Some page-specific styles are better placed in global styles to avoid Angular component CSS budget warnings.
- Logged-in shell changes affect many routes at once, so navigation, footer, sidebar, and modal behavior should be considered together.
- The custom API docs are first-class UI, not generated output, so content structure matters as much as visuals.
- API calls go through the generated client (`src/app/core/api/generated`, from `api/foodbot.v1.json`) via `ApiClient.call`. After a contract change run `npm run api:sync` (or `api:generate` for the pinned copy) and commit the output; CI fails on stale code. Import each generated function from its own `generated/fn/...` file, never from `generated/functions.ts`: each file assigns `fn.PATH` at the top level, so the barrel pulls every function into the bundle.
- Code that lazy pages use from `@angular/core` lands in the shared chunk that counts toward the initial budget. Prefer APIs the app already uses (`@Input`/`@Output`, `input()`, `inject(ElementRef)`) over new ones such as `model()` or `viewChild()` unless they earn their size.
- Feature gates read `EntitlementService` and show `UpgradePromptComponent` with the entitlement's own message. Do not write plan names in the UI.
- Error reporting lives in `core/observability/error-reporting.ts`. Import `@sentry/angular` only there and only through the lazy `import()`: a static import adds about 170 kB to the initial bundle even when no DSN is set. Sentry stays off unless `sentry.dsn` is set in runtime config, and breadcrumbs must never keep query strings or headers.
- The initial bundle budget is 500 kB (JS plus global CSS). The AI coach window (`core/components/coach-modal`) and the signed-in shell with its sidebar (`core/components/app-shell`) load through `@defer` in `app.component.html`, the home page is a lazy route, and password encryption (`auth-payload-encryption.ts`) is loaded with `import()` on sign-in or register. Keep them out of eager imports. The service worker is registered by `provideServiceWorkerRegistration()`; switch back to `provideServiceWorker` only if `SwUpdate` or `SwPush` is needed.
- CSS used by one lazy page or component belongs in that component's stylesheets, not `styles.css`, which counts toward the initial budget. Split it into a second stylesheet (as the integrations page and app shell do) when one file would pass the 4 kB component budget.
- Security headers (CSP, frame-ancestors, nosniff, Referrer-Policy, Permissions-Policy, HSTS) are generated into `netlify.toml` by `tools/security-headers.mjs`; edit that file and run `npm run headers:write`, and the build fails (`headers:check`) when the block is stale or a route is uncovered. The CSP has no `'unsafe-inline'` scripts, which is why critical-CSS inlining (`inlineCritical`) is off: its `onload` handler would be blocked. `/embed/*` is the only frameable path, so keep new top-level routes from starting with `e`, or update the generator. A new third-party host (API, Sentry ingest, images on http) must be added to the CSP there. Check with `npm run build && node tools/serve-dist.mjs` and a browser console.
