---
description: Read when creating a new plover app, from an empty directory to a built Worker.
---

# Create an app

This takes an app from an empty directory to a built Worker. Compare each file with the sample app `plover-todo` in the masseater/plover repository.

## Create package.json

```json
{
  "name": "<name>",
  "version": "0.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "prepare": "vp test list --filesOnly"
  },
  "imports": { "#/*": "./src/*" }
}
```

Add the packages.

```sh
vp add @r_masseater/plover effect alchemy @alchemy.run/cloudflare @effect/platform-node
vp add -D vite-plus typescript @cloudflare/workers-types @types/node
```

plover takes `effect`, the Alchemy packages and `vite-plus` as peers, because the types of the app and of plover must come from one copy of them. Every other package comes with plover. An app that stores data in D1 also adds `drizzle-orm`, and the tests of the testing skill need `@r_masseater/kelvorin` and `playwright-core`.

## Create vite.config.ts

```ts no-check
import { plover } from "@r_masseater/plover/vite";
import { defineConfig } from "vite-plus";

import { theme } from "./src/theme.ts";

export default defineConfig({
  plugins: [
    plover({
      name: "<name>",
      theme,
      visibility: "owner",
      optOut: { login: "Cloudflare Access guards it" },
    }),
  ],
});
```

`plover()` takes what holds for the whole app: its name, its theme and who may open it.

The app writes no `index.html`. plover generates the page.

## Create the route

```ts no-check
import { Route } from "effect/ui";

export const AppRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") });
```

Export it from a module that the pages can import, such as `src/routes.ts`. plover checks every link of the app against it.

## Create the first query, command and page

Declare each query and command in its own module, in a folder named after what it works on. The skill for server code shows how. The sample app's `src/todo` for the declarations and `src/draw-pages` for the pages are the reference.

## Create the server file

Create `src/<name>.server.ts` that implements each declaration with `toLayer`, and export each layer as a `const`.

## Create app.ts

`src/app.ts` names a page component for every route and the 404 page.

```ts no-check
import { page, pages, verbatim } from "@r_masseater/plover";
import { Main, NotFoundHeading } from "@r_masseater/plover/ui";

import { HomePage } from "#/home-page.ts";
import { messages } from "#/messages.ts";
import { AppRoute } from "#/routes.ts";

/** @stability experimental */
export const app = pages(AppRoute, {
  pages: {
    Home: page(HomePage, {
      head: () => ({ title: verbatim("<name>"), description: messages.text("homeDescription") }),
    }),
  },
  notFound: {
    head: () => ({
      title: messages.text("notFoundTitle"),
      description: messages.text("notFoundDescription"),
    }),
    view: (html) => Main(html).children(NotFoundHeading(html)),
  },
  i18n: messages,
});
```

The keys of `pages()`, and how a page gets its props, its shell and its texts, are in the rules of <skill:@r_masseater/plover#start-plover-app>.

Write the catalog as `src/messages.ts` with `defineMessages({ locales: ["ja"], defaultLocale: "ja", messages: { key: { ja: "..." } } })`.

Draw the icon as `src/icon.svg`. plover makes the favicon, the touch icon and the manifest icons from it.

Write the theme as `src/theme.ts` with `export const theme = defineTheme({ colorScheme: "light", light: { background, foreground, card, popover, primary, ... } })` from `@r_masseater/plover/theme`, colors made with `oklch(l, c, h)`, and pass it to `plover()` in `vite.config.ts`. Draw every screen with the parts of `@r_masseater/plover/ui`; the app has no style sheet.

## Create the server entry when it is needed

When a server file requires a service, or the app serves HTTP routes, `src/entry.server.ts` exports the Worker.

```ts no-check
import { server } from "@r_masseater/plover/worker";

import { TodoStore } from "#/store/index.server.ts";

export const worker = server({ layer: TodoStore.layer });
```

Without it, plover generates the Worker on its own.

## Build and check

```sh
vp install
vp build
vp check
```

The first build writes the types that `vp check` reads. From then on, run `vp check` before each build.

The build produces two results.

- `dist/ssr/index.js` is the Worker. `dist/client/` holds the browser assets and has no HTML, because the Worker renders every page into the generated template.
- `src/generated/plover.ts` exists. Commit it.

A type error in `server` that names a missing service means a `*.server.ts` file requires something that `layer` does not provide.

If the build fails, the error reference of the server-code skill lists each message and its fix.

Add the end-to-end test of the testing skill. A build is not proof that the app works.
