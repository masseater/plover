---
name: start-plover-app
description: >
  Use when creating a new full-stack Effect UI app with @masseater.dev/plover, from an empty
  directory to a built and deployed Worker: package.json, vite.config.ts, the shared route, the
  first query and command, the *.server.ts file, app.ts, the optional server entry, the first build
  and the Alchemy stack that deploys it. For what plover is and whether to use it, the discovery
  skill answers.
metadata:
  purpose: >
    Give an AI the exact files and order to create a working plover app and to check that it built,
    so a new app needs no copying from another app by guesswork.
  type: lifecycle
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - discover-plover
sources:
  - "masseater/masseater.dev:libs/plover/src/app/**"
  - "masseater/masseater.dev:libs/plover/src/features/split-build/**"
  - "masseater/masseater.dev:apps/plover-todo/**"
---

# start-plover-app

A plover app is a Vite project with a few file conventions. plover generates the browser entry, the HTML page and the Worker from them, so an app that follows the conventions needs no further setup. The smallest working app is the sample app of the framework, and every file below has a counterpart there.

## The files of an app

| File                                       | Holds                                                                          |
| ------------------------------------------ | ------------------------------------------------------------------------------ |
| `package.json`                             | The `name`, which becomes the `service.name` of every span and log             |
| `vite.config.ts`                           | `plugins: [plover()]` from `@masseater.dev/plover/vite`                        |
| A shared route module                      | The `Route.union` of the pages                                                 |
| Modules under `src/entities/<name>/model/` | The declarations of queries and commands                                       |
| Modules under `src/pages/<name>/`          | The screens                                                                    |
| `src/app/app.ts`                           | For an app with pages: `export const app = pages({ root, routes, prerender })` |
| `src/app/styles.css`                       | Optional. When it exists, plover adds Tailwind and links it from every page    |
| `src/app/<name>.server.ts`                 | The `toLayer` implementations                                                  |
| `src/app/entry.server.ts`                  | Optional: `export const worker = server({ http, layer })`                      |
| `src/app/generated/plover.ts`              | Written by the plugin. Commit it                                               |

The layers follow the monorepo's feature-sliced layout: `app`, `pages`, `entities` and `shared`.

## Rules

- `src/app/app.ts` exports the app as `app`. plover generates the client entry that hydrates it and the HTML page that the Worker renders it into, with the stylesheet, the modulepreload links and the scripts from the build manifest. The app writes no `index.html` and no client entry.
- An app without pages, such as an API or a background worker, has no `app.ts`.
- `entry.server.ts` exists only when the app has HTTP routes or server files that require services. It exports the Worker under the name `worker`, and `server` takes `http` and `layer`. `layer` is required exactly when a server file requires a service, and the type of `server` says which.
- Every HTML response gets the full page security headers: a CSP with `default-src 'self'`, COOP, COEP `credentialless` and CORP. Other responses get the API headers. A header the app already set is kept. The app adds no security middleware.
- A page that shows images from another origin, embeds a frame or loads a font from elsewhere declares those sources once with `pages({ root, routes, csp: { image, frame, font } })`. The Worker and the prerendered pages' `_headers` use the same policy. Declaring `frame` drops COEP, because an embedded player cannot be loaded under it. When a zone rule for pages served from R2 needs the same policy, keep the sources in a library, such as `EMBEDDED_VIDEO_SOURCES` of `security-headers`, because one app cannot import another.
- The Vite `base` is an absolute path such as `/`. It is the prefix of `_api`, `_rpc` and `_otlp`.
- `prerender` lists the paths to render at build time, such as `["/", "/about"]`. The build writes each as an HTML file to the static assets, so Cloudflare serves it without running the Worker, and the page still hydrates. List every page whose content does not depend on the request. A path that is not listed is rendered by the Worker on each request.
- `published: true` makes every link load the next page's document instead of routing in the page, and sends a `Speculation-Rules` header that points at `/_speculation-rules`, which the Worker serves, so the browser prerenders a page the reader is about to open without an inline script in the page. A site whose pages are served from R2 puts the same header on them, and the Worker must still serve the `/_*` paths. Set it on an app whose pages are all rendered ahead of time, such as a site published to static assets or R2: reading it then never calls the Worker, and the back and forward cache applies.
- The build fails when the output breaks a Cloudflare limit: more than 100,000 assets, an asset over 25 MiB, a Worker over 64 MiB, a `_headers` file with more than 100 rules or a line over 2,000 characters, or a later `_headers` rule that sets a header Cloudflare would join with an earlier one. The message names the file and the fix.
- A request for a missing file under `<base>assets/` gets 404 from the Worker instead of a page, so a tab left open across a deploy fails fast instead of running HTML as a script.
- `plover()` takes one optional option, `cloudflare`. It adds Tailwind when `src/app/styles.css` exists and does nothing under Vitest, so `vite.config.ts` has no mode switch.
- `vp dev` runs the app in workerd with no configuration. The official Cloudflare Vite plugin is never added.
- A change is proved by the end-to-end test of the sample app's shape, not by a build.

## Use cases

- [Create an app](usecases/create-app.md) goes from an empty directory to a built Worker and checks the result.
- [Deploy an app](usecases/deploy-app.md) writes the Alchemy stack that deploys and traces it.

## Common mistakes

### HIGH: Exporting the app or the Worker under another name

Wrong:

```ts no-check
export const App = pages({ root: Page, routes: AppRoute });
export const app = server({ http: routes });
```

Correct:

```ts no-check
// src/app/app.ts
export const app = pages({ root: Page, routes: AppRoute });
// src/app/entry.server.ts
export const worker = server({ http: routes });
```

The generated entries import `app` and `worker` by name.

### HIGH: Adding index.html or a client entry

plover generates both. A hand-written `index.html` is ignored, and a second client entry hydrates the page twice.

### MEDIUM: Adding the official Cloudflare Vite plugin

Alchemy is not compatible with `@cloudflare/vite-plugin`, and plover already runs the app as an Alchemy Worker.

### MEDIUM: Not committing generated/plover.ts

The generated file carries the types of `server`. Without it, a fresh checkout cannot type-check until the first build.
