---
name: start-plover-app
description: >
  Use when creating a new full-stack Effect UI app with @masseater.dev/plover, from an empty
  directory to a built and deployed Worker: package.json, vite.config.ts, index.html, the shared
  route, the first query and command, the *.server.ts file, the two entries, the first build and
  the Alchemy stack that deploys it. For what plover is and whether to use it, the discovery skill
  answers.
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

A plover app is a Vite project with two entries and a few conventions. The conventions are the whole interface, so an app that follows them needs no further setup. The smallest working app is the sample app of the framework, and every file below has a counterpart there.

## The files of an app

| File                                       | Holds                                                                             |
| ------------------------------------------ | --------------------------------------------------------------------------------- |
| `package.json`                             | The `name`, which becomes the `service.name` of every span and log                |
| `vite.config.ts`                           | `plugins: [plover()]` from `@masseater.dev/plover/vite`                           |
| `index.html`                               | The page template with `<div id="app"><!--app-html--></div>` and the client entry |
| A shared route module                      | The `Route.union` that both entries take                                          |
| Modules under `src/entities/<name>/model/` | The declarations of queries and commands                                          |
| Modules under `src/pages/<name>/`          | The screens                                                                       |
| `src/app/<name>.server.ts`                 | The `toLayer` implementations                                                     |
| `src/app/entry.server.ts`                  | `export const worker = serve({ app, routes, layer })`                             |
| `src/app/entry.client.ts`                  | `Effect.runFork(hydrate({ app, routes }))`                                        |
| `src/app/plover.gen.ts`                    | Written by the plugin. Commit it                                                  |

The layers follow the monorepo's feature-sliced layout: `app`, `pages`, `entities` and `shared`.

## Rules

- The Worker entry exports the handler under the name `worker`. The generated Worker module re-exports that name as the default export.
- `index.html` has the `#app` container and the `<!--app-html-->` marker. The server places the page at the marker, and `hydrate` looks for the container.
- The Vite `base` is an absolute path such as `/`. It is the prefix of `_rpc` and `_otlp`.
- The `layer` of `serve` provides the services that the server files require. `Layer.empty` is correct only while no server file requires anything.
- `plover()` takes four optional options: `entry`, `source`, `types` and `cloudflare`. Leave them out.
- Alchemy appends its own Cloudflare plugin when it deploys. plover detects that and adds none. The official Cloudflare Vite plugin is never added.
- A change is proved by the end-to-end test of the sample app's shape, not by a build.

## Use cases

- [Create an app](usecases/create-app.md) goes from an empty directory to a built Worker and checks the result.
- [Deploy an app](usecases/deploy-app.md) writes the Alchemy stack that deploys and traces it.

## Not working yet

There is no verified local dev server. `vp dev` on the sample app starts, but the Worker fails to load with `Failed to load url node:async_hooks`, because the plugin passes no `nodejs_compat` flag to the dev Worker. Check changes with the build and the Miniflare test until this is fixed.

## Common mistakes

### HIGH: Exporting the Worker under another name

Wrong:

```ts no-check
export const app = serve({ app: Page, routes: AppRoute, layer: Layer.empty });
```

Correct:

```ts no-check
export const worker = serve({ app: Page, routes: AppRoute, layer: Layer.empty });
```

Any other name leaves the Worker without a handler.

### HIGH: Leaving out `<!--app-html-->` or `id="app"` in index.html

The server cannot place the page, or `hydrate` fails with `NoSuchElementError` because it finds no `#app`.

### MEDIUM: Adding the official Cloudflare Vite plugin

Alchemy is not compatible with `@cloudflare/vite-plugin`, and plover already adds the Alchemy plugin.

### MEDIUM: Not committing plover.gen.ts

The generated file carries the types of `serve`. Without it, a fresh checkout cannot type-check until the first build.
