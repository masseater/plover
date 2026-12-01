# Breaking changes

Newest first. Each entry names what changed, the old form, the new form and how to find the old form in an app.

## Queries and commands take no key

A query's or command's key is its class name. plover's Vite plugin writes it in at build and test time, so `Query` and `Command` come from `@masseater.dev/plover` and the declaration has no key string. The call URL becomes `<base>_api/<ClassName>`, and two queries or commands with one class name fail the build.

Old form:

```ts no-check
import { Query } from "@effect/ui";

export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

New form:

```ts no-check
import { Query } from "@masseater.dev/plover";

export class ListTodos extends Query.Service<ListTodos>()({
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

Tests and trace queries that expect `/_api/todo/ListTodos` or a span named `todo/ListTodos` expect `/_api/ListTodos` and `ListTodos`.

Find it: search for `.Service<` with a string as the first argument, and for `from "@effect/ui"` imports of `Query` or `Command` in files that declare one.

## The website takes plover's compatibility settings

`vp dev`, the prerender run and the deployed Worker use one compatibility date. A stack that creates the website with `Website.Vite` passes `compatibility` from `@masseater.dev/plover/stack`. `authSite` already does.

Old form:

```ts no-check
Website.Vite("Web", { compatibility: { flags: ["global_fetch_strictly_public"] }, env });
```

New form:

```ts no-check
import { compatibility } from "@masseater.dev/plover/stack";

Website.Vite("Web", {
  compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
  env,
});
```

Find it: search for `Website.Vite(` in the `alchemy.run.ts` of a plover app.

## Queries and commands are URLs under `<base>_api`, and infinite queries work

The browser calls a query with `GET <base>_api/<key>?args=<json>` and a command with `POST <base>_api/<key>`. Only streams stay on `<base>_rpc`. An infinite query no longer stops the app with `UnsupportedService`, and its implementation takes `(args, cursor)` with the cursor as an `Option`.

The app's code does not change. What changes is what a test or a trace query expects.

- The Worker's request span for a call has `http.route` `/_api/<key>` instead of `/_rpc`, and the handler span is named after the key.
- The browser's span for a call is the Effect HTTP client span `GET` or `POST`, with `url.path` `/_api/<key>`.
- A plain query that took a page argument to work around the missing infinite query can become `Query.InfiniteService`.

Find it: search tests and dashboards for `_rpc`.

## `pages` takes the paths to prerender

`pages({ root, routes, prerender })` renders each listed path at build time into the static assets. Cloudflare serves those pages without running the Worker. The build also fails on output that breaks a Cloudflare limit, and a missing asset under `<base>assets/` answers 404.

Old form: `pages({ root, routes })`, with every page rendered by the Worker.

New form: `pages({ root, routes, prerender: ["/", "/about"] })`, listing every path whose page does not depend on the request.

Find it: search for `pages({` and list the routes that read no cookie, session or request data.

## One `app.ts` replaces `index.html`, `entry.client.ts` and `pages`

An app with pages declares them once in `src/app/app.ts`. plover generates the client entry and the HTML page from it, adds Tailwind when `src/app/styles.css` exists, and sets the full page security headers on every HTML response. `src/app/entry.server.ts` is optional and holds only `http` and `layer`.

Old form:

```ts no-check
// src/app/entry.client.ts
Effect.runFork(hydrate({ app: App, routes: AppRoute }));
// src/app/entry.server.ts
export const worker = server({
  pages: { root: App, routes: AppRoute },
  http: Layer.mergeAll(routes, securityHeaders),
  layer: Layer.empty,
});
// vite.config.ts
plugins: mode === "test" ? [] : [tailwindcss(), plover()];
```

New form:

```ts no-check
// src/app/app.ts
/** @stability experimental */
export const app = pages({ root: App, routes: AppRoute });
// src/app/entry.server.ts, only when there is http or a layer to give
export const worker = server({ http: routes });
// vite.config.ts
plugins: [plover()];
```

1. Move the root component out of `src/app/app.ts`, for example to `src/app/root.ts`, and write the new `app.ts` with `pages` from `@masseater.dev/plover`.
2. Delete `index.html` and `src/app/entry.client.ts`. A `<link>` or `<meta>` that `index.html` held goes into the app's head.
3. Remove `pages` from `server`, remove `layer: Layer.empty`, and remove `securityHeaders` from `http`. Delete `entry.server.ts` when nothing is left.
4. Replace the plugins with `plover()` and drop the `@tailwindcss/vite` dependency unless another build uses it.

Find it: search for `plover/client`, `pages: {` and `securityHeaders` in a plover app.

## The generated file moved to `src/app/generated/plover.ts`

The build writes the generated module to `src/app/generated/plover.ts` instead of `src/app/plover.gen.ts`. It imports the app's files through `#/` and is formatted with oxfmt, so lint and formatting skip it through the `generated` folder.

Old form: `src/app/plover.gen.ts`, imported as `./plover.gen.ts`.

New form: `src/app/generated/plover.ts`, imported as `#/app/generated/plover.ts`.

Delete the old file, run `vp build` once to write the new one, and update every import of the old path. Tool settings that name the old path, such as a fallow `alwaysUsed` entry, change with it.

Find it: search for `plover.gen`.

## `pageHead` takes the title as an `Option`

`pageHead` and `pageTitleOf` of `@masseater.dev/effect-ui` take `title: Option.Option<string>`. `Option.none()` shows only the site name.

Old form:

```ts no-check
pageHead({ site, title: "Songs", description, path, type: "website", extra: [] });
```

New form:

```ts no-check
pageHead({ site, title: Option.some("Songs"), description, path, type: "website", extra: [] });
```

Find it: search for `pageHead(` and `pageTitleOf(`.

## `serve` became `server`

The Worker entry takes `pages` and `layer`, and `pages` is optional. The old `serve` function is gone.

Old form:

```ts no-check
export const worker = serve({ app: TodosPage, routes: TodoRoute, layer: TodoStore.layer });
```

New form:

```ts no-check
export const worker = server({
  pages: { root: TodosPage, routes: TodoRoute },
  layer: TodoStore.layer,
});
```

An app without pages leaves `pages` out, and then needs neither `index.html` nor `entry.client.ts`.

Find it: search for `serve(` imported from `@masseater.dev/plover/worker`.
