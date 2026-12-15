---
description: Read when creating a new plover app, from an empty directory to a built Worker.
---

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

## Create vite.config.ts

```ts no-check
import { plover } from "@masseater.dev/plover/vite";
import { defineConfig } from "vite-plus";

export default defineConfig({ plugins: [plover()] });
```

The app writes no `index.html`. plover generates the page.

## Create the route

```ts no-check
import { Route } from "effect/ui";

export const AppRoute = Route.union({ Home: Route.make("/"), NotFound: Route.make("/*") });
```

Put it where the pages can import it, such as `src/shared/config/routes.ts`.

## Create the first query, command and page

Declare each query and command in its own module under `src/entities/<name>/model/`. The skill for server code shows how. The sample app's `src/entities/todo` and `src/pages/todos` are the reference.

## Create the server file

Create `src/<name>.server.ts` that implements each declaration with `toLayer`, and export each layer as a `const`.

## Create app.ts

`src/app.ts` names a page component for every route and what only the app can decide: the site, the 404 page, the page shown when a page fails, and whether the app is public.

```ts no-check
import { page, pages, verbatim } from "@masseater.dev/plover";
import { FailedPage, NotFoundHeading } from "@masseater.dev/plover/ui";

import { AppRoute, messages } from "#/config/index.ts";
import { HomePage } from "#/pages/home/index.ts";

import { theme } from "./theme.ts";

const SITE = { name: "<name>" } as const;

/** @stability experimental */
export const app = pages(AppRoute, {
  pages: {
    Home: page(HomePage, {
      head: () => ({ title: verbatim(SITE.name), description: messages.text("homeDescription") }),
    }),
  },
  notFound: {
    head: () => ({
      title: messages.text("notFoundTitle"),
      description: messages.text("notFoundDescription"),
    }),
    view: (html) => NotFoundHeading(html),
  },
  i18n: messages,
  theme,
  site: SITE,
  error: FailedPage,
  visibility: "private",
});
```

A page is an `Html.component`. `page(Component, { props: ({ params }) => ..., head })` builds its props from the route, so a page reads `html.props` and never subscribes to the router. A layout shared by every page is a `shell`: a component with `slots: ["page"]` that places `html.slots.page` and gets the current route as its `route` prop. `layout(AppRoute, { name, head, view: (html, page, route) => ... })` writes a shell that has no state, and `plain(name, Schema.Struct({ ... }), (html, props) => ...)` a page that has none. `transitionTypes`, given the route before and after a navigation, names the view transition types the navigation starts.

Every text a page shows comes from the app's catalog, `defineMessages({ locales: ["ja"], defaultLocale: "ja", messages: { key: { ja: "..." } } })` in a config module, shown with `messages.text("key", args)` while a view or a head runs. Numbers, money, dates and lists go through `formatNumber`, `formatMoney`, `formatDateTime` and `formatList`, and data such as a title from the database through `verbatim`, inside an element with `translate="no"` when it is user content. A string literal as a child fails the build.

Draw the icon as `src/icon.svg`. plover makes the favicon, the touch icon and the manifest icons from it.

Write the theme as `src/theme.ts` with `export const theme = defineTheme({ colorScheme: "light", light: { background, foreground, card, popover, primary, ... } })` from `@masseater.dev/plover/theme`, colors made with `oklch(l, c, h)`, and pass it to `pages()` as `theme`. Draw every screen with the parts of `@masseater.dev/plover/ui`; the app has no style sheet.

## Create the server entry when it is needed

When a server file requires a service, or the app serves HTTP routes, `src/entry.server.ts` exports the Worker.

```ts no-check
import { server } from "@masseater.dev/plover/worker";

import { TodoStore } from "#/store/index.server.ts";

export const worker = server({ layer: TodoStore.layer });
```

Without it, plover generates the Worker on its own.

## Build and check

```sh
vp build
vp check
```

The build produces two results.

- `dist/ssr/index.js` is the Worker. `dist/client/` holds the browser assets and has no HTML, because the Worker renders every page into the generated template.
- `src/generated/plover.ts` exists. Commit it.

A type error in `server` that names a missing service means a `*.server.ts` file requires something that `layer` does not provide.

If the build fails, the error reference of the server-code skill lists each message and its fix.

Add the end-to-end test of the testing skill. A build is not proof that the app works.
