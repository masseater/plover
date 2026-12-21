# @r_masseater/cloudflare-site

This workspace holds what the apps of masseater import to deploy to Cloudflare from their own repositories, published to npm because those repositories cannot link to this one.

- Each subpath keeps the name it had in `@masseater.dev/cloudflare-account`. The parts for a whole zone or account stay there and are not published.
- `@r_masseater/plover`, `@r_masseater/og-card`, `@r_masseater/workers-otel` and `vite-plus` are optional peers, because only some subpaths import them and a stack must use the same copy as the app.
- The Worker that hands out the Web Analytics token is deployed from `src/api/web-analytics-token.ts`, which is in `files` and found through `PACKAGE_URL`.
- Import each Cloudflare resource from its own subpath, such as `@alchemy.run/cloudflare/R2`, and load `Providers`, `StateStore` and `Workers` with `import()` where they are used. The root of `@alchemy.run/cloudflare` and these three modules load `@effect/platform-node`, which a published manifest may not list, so a static import makes `msch publish compat` fail on every subpath.
