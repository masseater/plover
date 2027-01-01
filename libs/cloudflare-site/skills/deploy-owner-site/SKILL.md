---
name: deploy-owner-site
description: >
  Use when an app of masseater is deployed to Cloudflare with Alchemy from its own repository:
  the stack props that trace its Workers, a site under a path of masseater.dev, an MCP server or
  site behind the owner's Access application, a D1 database or R2 bucket located in Japan, and the
  Vite+ deploy:production task that fails when the deployed site does not answer as expected.
  Covers the subpaths of @r_masseater/cloudflare-site and the mistakes that let a broken deploy
  pass.
---

# deploy-owner-site

This skill exists to let an AI deploy one of masseater's apps from its own repository with the same Cloudflare settings as every other app, and to make `vp run deploy:production` fail when the deployed site is broken.

## Setup

```sh
vp add -D @r_masseater/cloudflare-site @r_masseater/plover @r_masseater/og-card satori @resvg/resvg-js @r_masseater/workers-otel alchemy @alchemy.run/cloudflare effect vite-plus
```

The package takes these as peers so that the stack uses the same Alchemy, Effect and plover as the app. Install the `@r_masseater/*` peers at the exact versions that `peerDependencies` lists. Do not add `@distilled.cloud/cloudflare` to an app that does not import it. The package manager installs this peer by itself, and a version pinned in the app can move ahead of the one that Alchemy uses, which makes the deployment fail.

## Core patterns

### Trace the Workers of the stack

Pass `tracedStackProps()` to `Stack`. It traces every Worker into Workers Observability, keeps a sampling rate that the governor lowered, and adds the providers plover needs.

```ts
import { ploverPathSite } from "@r_masseater/cloudflare-site/path-site";
import { tracedStackProps } from "@r_masseater/cloudflare-site/traced-providers";
import { Stack } from "alchemy";
import { Effect } from "effect";

export default Stack(
  "notes",
  tracedStackProps(),
  Effect.gen(function* stack() {
    const { url } = yield* ploverPathSite("/notes");
    return { url };
  }),
);
```

`sampledStackProps({ traceSampleRate, logSampleRate })` samples instead of keeping every trace.

### Serve a site under a path of masseater.dev

`ploverPathSite(basePath)` deploys a plover Worker on `masseater.dev<basePath>*`, and `pathSite({ basePath })` builds a static site with `vp build` into `dist` and deploys it there. In `vite.config.ts`, `pathSiteConfig({ basePath, name, indexed, routes, card })` sets the base, the plover plugin with the name, the visibility and the shared theme, the link preview image and the deploy tasks. `theme` takes another theme, such as one from `pathSiteThemeWith` of the same entry. The pages set `published: true` and draw the shared header with `PathSiteStage` from `@r_masseater/cloudflare-site/path-site-pages`. The site installs the font of that theme with `vp add -D @fontsource-variable/roboto-flex`.

`basePath` starts with `/` and has no trailing slash: `/notes`, not `/notes/`.

### Put an app behind the owner's Access

`ownerAccess({ id, name, host, loopbackClients })` creates the Access application of a site, and `ownerMcpAccess({ id, name, host, portalServerId })` that of an MCP server. Both allow the owner through the reusable `OwnerPolicy` and return `ACCESS_TEAM_DOMAIN` and `ACCESS_AUDIENCE` for the Worker's `env`. Never write the owner's e-mail address into an app.

### Keep data in Japan

`japanDatabase(id, { migrations, name })` from `/japan-database` and `japanBucket(id, { name, lifecycleRules })` from `/japan-bucket` create a protected D1 database and R2 bucket located in Japan. `japanPlacement()` from `/japan` places a Worker next to them.

### Check the deploy

`ownerSiteRun(checks)` from `/run-tasks` gives `dev`, `deploy`, `destroy` and a `deploy:production` that deploys the `prod` stage and then runs every check, failing when the deploy or any check fails. An MCP server behind Access checks that it refuses a request without a token:

```ts
import { ownerSiteRun, rejectsUnauthenticated } from "@r_masseater/cloudflare-site/run-tasks";
import { defineConfig } from "vite-plus";

export default defineConfig({
  run: ownerSiteRun([rejectsUnauthenticated("https://notes.masseater.dev/mcp")]),
});
```

A page checks with `servesPage({ url, marker })`, which waits until the page holds the marker.

## Common mistakes

### HIGH: Deploying without a check

Wrong:

```ts
export const run = { tasks: { "deploy:production": "alchemy deploy --stage prod --yes" } };
```

Correct:

```ts
export const run = ownerSiteRun([rejectsUnauthenticated(MCP_URL)]);
```

A deploy that leaves the MCP server open to everyone, or a page that no longer renders, passes.

### HIGH: Running the checks with `;` after the deploy

`alchemy deploy --stage prod --yes; <checks>` exits with the status of the checks, so a failed deploy passes while the old version still answers. `deployCheckedBy` and `ownerSiteRun` run the checks and keep the failure of the deploy.

### MEDIUM: Writing a stack without traced props

A `Stack` with `providers()` of `@alchemy.run/cloudflare` alone deploys Workers with no traces and raises a rate the governor lowered. Use `tracedStackProps()` or `sampledStackProps`.
