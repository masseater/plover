# @r_masseater/cloudflare-site

This workspace holds what the apps of masseater import to deploy to Cloudflare from their own repositories, published to npm because those repositories cannot link to this one.

- Only the parts that one app deploys belong here. The parts for a whole zone or account stay in [masseater/masseater.dev](github:masseater/masseater.dev) and are not published.
- `@r_masseater/plover`, `@r_masseater/og-card`, `@r_masseater/workers-otel` and `vite-plus` are optional peers, because only some subpaths import them and a stack must use the same copy as the app.
- Import each Cloudflare resource from its own subpath, such as `@alchemy.run/cloudflare/R2`, and load `Providers`, `StateStore` and `Workers` with `import()` where they are used. The root of `@alchemy.run/cloudflare` and these three modules load `@effect/platform-node`, which a published manifest may not list, so a static import makes `msch publish compat` fail on every subpath.
