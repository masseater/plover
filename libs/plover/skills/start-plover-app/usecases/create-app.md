# Create an app

This takes an app from an empty directory to a built Worker. Create it in `apps/<name>` of the masseater.dev monorepo, and compare each file with the sample app.

## Create package.json

```json
{
  "name": "<name>",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "imports": { "#/*": "./src/*" },
  "dependencies": {
    "@effect/ui": "catalog:",
    "@masseater.dev/plover": "workspace:*",
    "effect": "catalog:stack"
  },
  "devDependencies": {
    "@cloudflare/workers-types": "catalog:",
    "@types/node": "catalog:",
    "typescript": "catalog:stack",
    "vite-plus": "catalog:stack"
  }
}
```

Run `vp install` after adding the directory.

## Create vite.config.ts and index.html

An app without pages needs only `vite.config.ts`. Leave out `index.html` and `entry.client.ts`, and leave `pages` out of `server`.

```ts no-check
import { plover } from "@masseater.dev/plover/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({ plugins: [plover()] });
```

```html
<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
  </head>
  <body>
    <div id="app"><!--app-html--></div>
    <script type="module" src="/src/app/entry.client.ts"></script>
  </body>
</html>
```

## Create the route

```ts no-check
import { Route } from "@effect/ui";

export const AppRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") });
```

Put it where both entries can import it, such as `src/shared/config/routes.ts`.

## Create the first query, command and page

Declare each query and command in its own module under `src/entities/<name>/model/`. The skill for server code shows how. The sample app's `src/entities/todo` and `src/pages/todos` are the reference.

## Create the server file

Create `src/app/<name>.server.ts` that implements each declaration with `toLayer`, and export each layer as a `const`.

## Create the two entries

`src/app/entry.server.ts` exports the Worker.

```ts no-check
import { server } from "@masseater.dev/plover/worker";

import { Page } from "#/pages/home/index.ts";
import { AppRoute } from "#/shared/config/index.ts";

export const worker = server({ pages: { root: Page, routes: AppRoute }, layer: Layer.empty });
```

`src/app/entry.client.ts` hydrates the page.

```ts no-check
import { hydrate } from "@masseater.dev/plover/client";
import { Effect } from "effect";

import { Page } from "#/pages/home/index.ts";
import { AppRoute } from "#/shared/config/index.ts";

Effect.runFork(hydrate({ app: Page, routes: AppRoute }));
```

## Build and check

```sh
vp build
vp check
```

The build produces two results.

- `dist/ssr/index.js` is the Worker. `dist/client/` holds the browser assets and has no `index.html`, because the Worker keeps it as the page template.
- `src/app/generated/plover.ts` exists. Commit it.

A type error in `server` that names a missing service means a `*.server.ts` file requires something that `layer` does not provide.

If the build fails, the error reference of the server-code skill lists each message and its fix.

Add the end-to-end test of the testing skill. A build is not proof that the app works.
