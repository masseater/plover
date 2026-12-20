---
name: start-plover-app
description: >
  Use when creating a new full-stack Effect UI app with @r_masseater/plover, from an empty
  directory to a built and deployed Worker: package.json, vite.config.ts, the shared route, the
  first query and command, the *.server.ts file, app.ts, the optional server entry, the first build
  and the Alchemy stack that deploys it. For what plover is and whether to use it, the discovery
  skill answers.
---

# start-plover-app

This skill exists to give an AI the exact files and order to create a working plover app and to check that it built, so a new app needs no copying from another app by guesswork.

A plover app is a Vite project with a few file conventions. plover generates the browser entry, the HTML page and the Worker from them, so an app that follows the conventions needs no further setup. The smallest working app is the sample app of the framework, and every file below has a counterpart there.

## 前提

- <skill:@r_masseater/plover-skills#discover-plover>

## The files of an app

| File                                 | Holds                                                                                                         |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `package.json`                       | The `name`, which becomes the `service.name` of every span and log                                            |
| `vite.config.ts`                     | `plugins: [plover()]` from `@r_masseater/plover/vite`                                                         |
| A shared route module                | The `Route.union` of the pages                                                                                |
| One module for each query or command | Its declaration, in a folder named after what it works on                                                     |
| One module for each page             | The screen                                                                                                    |
| `src/app.ts`                         | For an app with pages: `export const app = pages(routes, { pages, notFound, i18n, site, error, visibility })` |
| `src/icon.svg`                       | For an app with pages: the one icon plover makes every other icon from                                        |
| `src/theme.ts`                       | For an app with pages: `export const theme = defineTheme({ ... })`, the only place the app chooses a color    |
| `src/<name>.server.ts`               | The `toLayer` implementations                                                                                 |
| `src/entry.server.ts`                | Optional: `export const worker = server({ http, layer })`                                                     |
| `src/generated/plover.ts`            | Written by the plugin. Commit it                                                                              |

The sample app groups its modules by what they work on: `src/todo` holds the declarations and `src/todos` the pages. There are no layers.

## Rules

- `src/app.ts` exports the app as `app`. plover generates the client entry that hydrates it and the HTML page that the Worker renders it into, with the stylesheet, the modulepreload links and the scripts from the build manifest. The app writes no `index.html` and no client entry.
- An app without pages, such as an API or a background worker, has no `app.ts`.
- `pages(routes, definition)` takes the routes and, in `pages`, one `page(Component, { props, head })` for every route but the catch-all, so a route without a page fails the type check. `head` gives the title and description of the page from its route. The routes need a catch-all `"/*"` route, and `notFound` holds its head and view, the one place the 404 page is written. `found: (route) => boolean` on a page answers 404 with `notFound` for a route whose data does not exist, such as an unknown slug. `notFound.head` is a function, because the text it gives is read in the locale of the request. The definition also requires `i18n` (the catalog from `defineMessages`, whose locales set `lang` and `dir`), `theme` (from `src/theme.ts`, which also sets the theme color and the color scheme), `site` (its name) and `visibility`. A page that fails shows plover's failed page with status 500, which names the trace id of the request that failed when there is one, and the app writes no page of its own for it. An optional `shell` is a component with the slot `page` that wraps every page, such as a layout with the navigation; it gets the current route as its `route` prop. A shell without state of its own is `layout(routes, { name, head?, view: (html, page, route) => ... })`, and a page or component without state is `plain(name, propsSchema, (html, props) => ...)`.
- Every text a view or a head shows is a `LocalizedText`: `messages.text` from the catalog, a format function (`formatNumber`, `formatMoney`, `formatDateTime`, `formatRelative`, `formatList`, `truncateGraphemes`) or `verbatim` for data. The build fails on a string literal or template shown as text or a label, a template that joins messages, `toLocale*String`, `substring` or `substr` on shown text, a prerendered page that shows text outside these in the `x-pseudo` locale, and a physical CSS property such as `margin-left` or `text-align: left` in the stylesheet. Text inside an element with `translate="no"` is not checked.
- A page is a component whose props `page` builds from the route with `props`, so a page never subscribes to the router. A page keeps its state across navigations while its `key` stays the same; the default key keeps it for every route the page serves.
- In the browser, hovering or focusing a link for 50 ms, or touching it, loads the next page's queries and chunks before the navigation, from the queries the page component declares. A page whose queries need a service the app does not serve, such as one it provides with `Component.provide`, passes `prefetch: false`, and the type check says so. A link that must not prefetch carries `data-plover-prefetch="off"`. `visibility: "private"` adds `noindex` and a `robots.txt` that disallows everything, and keeps the prerendered pages out of the static assets, so every page goes through the Worker and whatever guards it. A public app passes `{ origin, image, indexed, routes }` as `as const satisfies Visibility`, with `routes` listing each route path of the app except `/*`, and plover adds the canonical URL, OGP and a Schema.org `WebPage` in JSON-LD, which a page's `head` extends with `jsonLd`. The build draws an OGP image of each prerendered page from its title and description; other pages use `image`. An indexed app also serves `sitemap.xml` and `llms.txt`, which lists the prerendered pages with their titles and descriptions. A page that sets a head from its data still wins.
- plover writes the head of every page and serves `/robots.txt`, `/manifest.webmanifest`, `/_health`, which answers the build's commit, and `/_ready`, which answers 200 only when every D1, KV and R2 binding answers within 2 seconds.
- Browser agents see every public query and every public, reversible command as a WebMCP tool on `document.modelContext`, and a `CommandForm` of such a command carries `toolname` and `tooldescription`.
- The build fails on `console` in app code; log with `Effect.log`. It fails when a `defineFlag({ key, expiresOn, defaultValue })` is past `expiresOn`, when an `@font-face` lacks `size-adjust`, `ascent-override` or `descent-override` and `font-display: swap` or `optional`, when a `<video>`, `<iframe>` or outer `<svg>` has no size, and when the first image in `<main>` lacks `fetchpriority="high"` or is lazy. A request whose `Accept` asks for JSON gets a 404 or 500 as `application/problem+json`. The app writes none of these.
- The build fails when `src/icon.svg` is missing, when the 404 page does not answer 404, or when a prerendered page or the 404 page has no title or description, or does not have exactly one `<h1>`, or shares its title with another page, has an `<img>` without `width` and `height`, or breaks an axe rule such as an image without `alt`, an input without a label or a link without a name. axe checks the 404 page and the first five pages of each route, so a site with many pages still builds quickly. A published app also gets `404.html` in its static assets.
- A view shows a query only through `shown(html, result, (value) => ...)`, or `shownList(html, result, { empty, ready })` when the value is a list, where `empty` is the `LocalizedText` of the empty state and `ready` gets a non-empty array. plover draws the loading skeleton and the failed state, which names the trace id of the failed request, so every app shows them the same way. `shown` refuses a list. `settled(result)` gives the value as an `Option` and `settledList(result)` a list that is empty until the query is ready, where only a ready value matters, such as the arguments of a dependent query, and `together({ a, b })` waits for several queries. The app imports `AsyncResult` only as a type, and the build fails on a value import.
- `entry.server.ts` exists only when the app has HTTP routes or server files that require services. It exports the Worker under the name `worker`, and `server` takes `http` and `layer`. `layer` is required exactly when a server file requires a service, and the type of `server` says which.
- Every HTML response gets the full page security headers: a CSP with `default-src 'self'` and `require-trusted-types-for 'script'; trusted-types default`, COOP, COEP `credentialless` and CORP. The browser refuses every string written where it would be parsed as HTML or run as script, except a script URL of the page's own origin (a `blob:` URL the page made included), which plover's `default` policy lets through so workers start, and script text that is JSON, such as the JSON-LD that the head updates on navigation, and the build fails on `innerHTML`, `outerHTML`, `srcdoc`, `insertAdjacentHTML`, `createContextualFragment`, `setHTMLUnsafe`, `document.write` and a `javascript:` address in the app's code. Other responses get the API headers. A header the app already set is kept. The app adds no security middleware.
- A page that shows images from another origin, embeds a frame or loads a font from elsewhere declares those sources once with `pages(routes, { ..., csp: { image, frame, font } })`. The Worker and the prerendered pages' `_headers` use the same policy. Declaring `frame` drops COEP, because an embedded player cannot be loaded under it. When a zone rule for pages served from R2 needs the same policy, keep the sources in a library, such as `EMBEDDED_VIDEO_SOURCES` of `@r_masseater/workers-otel/security-headers`, because one app cannot import another.
- The Vite `base` is an absolute path such as `/`. It is the prefix of `_api`, `_rpc` and `_otlp`.
- A site served under a path of a shared host, such as `example.com/docs`, sets the Vite `base` to that path, such as `/docs/`, and routes the Worker with `routes: [{ pattern: "example.com/docs*", zoneName: "example.com" }]` in place of `domain`. plover prefixes the assets, `_headers` and the prerendered pages with it.
- A page whose view needs code it loads with `import()` before it can draw, such as a Markdown body split into its own chunk, names that load in `pages(routes, { ..., preload: (route) => ... })`. The server renders with the code loaded, and the browser runs `preload` for the current route before it hydrates, so the server's nodes stay instead of being replaced by an empty view.
- `prerender` lists the paths to render at build time, such as `["/", "/about"]`. The build writes each as an HTML file to the static assets, so Cloudflare serves it without running the Worker, and the page still hydrates. List every page whose content does not depend on the request. A path that is not listed is rendered by the Worker on each request.
- `published: true` makes every link load the next page's document instead of routing in the page, and sends a `Speculation-Rules` header that points at `/_speculation-rules`, which the Worker serves, so the browser prerenders a page the reader is about to open without an inline script in the page. A site whose pages are served from R2 puts the same header on them, and the Worker must still serve the `/_*` paths. Set it on an app whose pages are all rendered ahead of time, such as a site published to static assets or R2: reading it then never calls the Worker, and the back and forward cache applies.
- The build fails when the output breaks a Cloudflare limit: more than 100,000 assets, an asset over 25 MiB, a Worker over 64 MiB, a `_headers` file with more than 100 rules or a line over 2,000 characters, or a later `_headers` rule that sets a header Cloudflare would join with an earlier one. The message names the file and the fix.
- A request for a missing file under `<base>assets/` gets 404 from the Worker instead of a page, so a tab left open across a deploy fails fast instead of running HTML as a script.
- A view draws only with the parts of `@r_masseater/plover/ui`: layout (`Page`, `Stack`, `Cluster`, `Grid`, `Split`, `Surface`), text (`Heading`, `Text`, `Link`, `ButtonLink`), the kit controls (`Button`, `Dialog`, `Tabs` and the others), the fields (`Field`, `Input`, `HiddenInput`, `TextArea`, `NativeSelect`), the forms (`CommandForm`, `FilterForm`) and the guards (`ConfirmDialog`, `UndoNotice`), tables, the sidebar (`SidebarFrame`, `SidebarPanel`, `SidebarItem` and the others) and charts (`Series`, `PlotCanvas`, `PlotLabel`, `PlotRule`, `PlotColumns`). The build fails on an import of `effect/ui/kit`, a bare `html.button`, `html.a`, `html.input`, heading or table element, `.class()`, `.style()` and any style sheet the app imports or keeps under `src/`.
- Every page draws its content inside one `Main(html)`, and plover's frame puts the skip link to it, the offline notice and the reduced-motion rule around every page, so an app writes none of them. The build fails on a page without exactly one `main`, on a click or key handler on a structural element such as `div`, `span`, `li` or `section`, and on any axe rule of WCAG 2.2 AA and the best practices, run in a browser with the page laid out.
- A field always has a name a screen reader reads: `Input` and `TextArea` take `label`, a `LocalizedText` or the control that `Field` passes, and `Input` takes `autocomplete`, so the type check fails on an unnamed field or one without an autofill token. `Field(html, { label, description, error, control })` writes the label, the description and the error with its icon, and marks the control invalid while `error` is `Option.some`.
- A form that runs a command is a `CommandForm(html, { command, submit, dirty, onSubmit, children })`. On submit it moves the focus to the first invalid field, ignores a second submit while the command runs and disables its button, and while `dirty` is true asks before the page leaves. A form that only filters what the page shows, such as a search box, is a `FilterForm(html, { onSubmit, children })`.
- A command declares its `impact`: `"reversible"`, or `"destructive"` with a `confirmation: Confirmation` argument. Only `ConfirmDialog`, through `onConfirm`, and `UndoNotice`, through its `Committed` event once its five seconds pass without Undo, give a `Confirmed` value, so the type check fails on a destructive command sent without asking the person first.
- `src/theme.ts` sets the colors in OKLCH for `light`, `dark` or both, the extra `tones` a part can take, the `series` colors of charts, the radius, the density, the fonts and the heading weight. plover writes the theme as CSS, and the build fails on a text or control color below the WCAG 2.2 AA contrast against its background, which includes every series against the page and the card. `tone` and `series` take only the names the theme registers, and a color of plover's own palette is written through `Tone` from `@r_masseater/plover/ui`, as `Tone.primary`.
- Parts that set a look of their own, such as `Surface`, `Text`, `Link`, `SidebarItem`, `Sticky` and `Visible`, can be laid over a layout part, as in `Stack(Surface(html.section, { padding: "lg" }), { gap: "md" })`. Two layout parts cannot share an element: the outer one wins, so nest elements instead.
- Code that builds DOM by hand, such as a player that redraws on every frame, builds its nodes with `dom()` and the `Dom` parts (`DomButton`, `DomToggle`, `DomHeading`, `DomLink`, `DomDisclosure`, `DomProgress`, `DomIcon`), lays them out with the same parts as a view, as in `Stack(Surface(dom("section")), { gap: "md" }).children(...)`, sizes them with `place()`, colors data with `paintSeries()` and reads the theme's colors for a canvas with `themeColors()`. A scrolling list of tracks with sticky names uses `Timeline`, `TimelineBody`, `TimelineHeads`, `TimelineHead`, `TimelineLanes` and `Playhead`. The build fails on `className`, `classList`, an inline `style`, `setAttribute("class")` or `setAttribute("style")`, and `createElement` of a control, heading, table or link.
- A workspace whose screen deliberately does not follow the theme of the app, such as a pixel-art game scene, declares `"plover": { "widget": true }` in its `package.json` and exports a scoped effect that links its own sheet. The app imports that effect, never the sheet.
- `plover()` takes one optional option, `cloudflare`, and does nothing under Vitest, so `vite.config.ts` has no mode switch.
- `vp dev` runs the app in workerd with no configuration. The official Cloudflare Vite plugin is never added.
- A change is proved by the end-to-end test of the sample app's shape, not by a build.

## Use cases

- [Create an app](usecases/create-app.md) goes from an empty directory to a built Worker and checks the result.
- [Deploy an app](usecases/deploy-app.md) writes the Alchemy stack that deploys and traces it.

## Common mistakes

### HIGH: Exporting the app or the Worker under another name

Wrong:

```ts no-check
export const App = pages(AppRoute, definition);
export const app = server({ http: routes });
```

Correct:

```ts no-check
// src/app.ts
export const app = pages(AppRoute, definition);
// src/entry.server.ts
export const worker = server({ http: routes });
```

The generated entries import `app` and `worker` by name.

### HIGH: Adding index.html or a client entry

plover generates both. A hand-written `index.html` is ignored, and a second client entry hydrates the page twice.

### MEDIUM: Adding the official Cloudflare Vite plugin

Alchemy is not compatible with `@cloudflare/vite-plugin`, and plover already runs the app as an Alchemy Worker.

### MEDIUM: Not committing generated/plover.ts

The generated file carries the types of `server`. Without it, a fresh checkout cannot type-check until the first build.

This skill describes [`libs/plover/src`](../../src), [`libs/plover/src/split-build`](../../src/split-build) and [`apps/plover-todo`](https://github.com/masseater/masseater.dev/tree/74a5ed875108405b010fa2ba365c75d3d11cba91/apps/plover-todo).
