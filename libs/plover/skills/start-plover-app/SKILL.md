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

| File                                 | Holds                                                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `package.json`                       | The `name`, which becomes the `service.name` of every span and log, and the `prepare` script, which writes the types of `vite.config.ts`                |
| `vite.config.ts`                     | `plugins: [plover({ name, theme, visibility, optOut })]` from `@r_masseater/plover/vite`, the values of the whole app                                   |
| A shared route module                | The `Route.union` of the pages                                                                                                                          |
| One module for each query or command | Its declaration, in a folder named after what it works on                                                                                               |
| One module for each page             | The screen                                                                                                                                              |
| `src/app.ts`                         | For an app with pages: `export const app = pages(routes, { pages, notFound, i18n })`                                                                    |
| `src/icon.svg`                       | For an app with pages: the one icon plover makes every other icon from                                                                                  |
| `src/theme.ts`                       | For an app with pages: `export const theme = defineTheme({ ... })`, which `vite.config.ts` passes to `plover()`; the only place the app chooses a color |
| `src/<name>.server.ts`               | The `toLayer` implementations                                                                                                                           |
| `src/entry.server.ts`                | Optional: `export const worker = server({ http, layer })`                                                                                               |
| `src/generated/plover.ts`            | Written by the plugin. Commit it                                                                                                                        |

The sample app groups its modules by what they work on: `src/todo` holds the declarations and `src/draw-pages` the pages. There are no layers.

The root of the repository installs `@r_masseater/msch` and builds its `vite.config.ts` with `defineConfig` of msch, which turns the lint rules of plover on. `vp build` stops in a repository where they are off.

## Rules

### What plover already does

The app writes none of these, and plover does them the same way in every app.

| Part             | What plover does                                                                                                                                                     |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Entry and page   | Generates the client entry that hydrates `app`, and the HTML page with its stylesheet, scripts and preload links                                                     |
| Code per page    | Loads the JavaScript and CSS of a page only when that page is opened. The confirmation dialog and the toasts load on first use                                       |
| Page frame       | Puts the skip link, the offline notice and the reduced-motion rule around every page                                                                                 |
| Slow queries     | Sends the page after 100 ms at the latest, with the loading state of each query that has not ended, and brings the answers in the same response for up to 10 seconds |
| Failed page      | Answers status 500 and shows the trace id of the failed request when there is one                                                                                    |
| Fixed addresses  | Serves `/robots.txt`, `/manifest.webmanifest`, `/_health` with the commit of the build, and `/_ready`, which answers 200 once D1, KV and R2 answer                   |
| JSON clients     | Answers a 404, 410 or 500 without a JSON body as `application/problem+json` when `Accept` asks for JSON                                                              |
| Missing assets   | Answers 404 under `<base>assets/`, so a tab left open across a deploy does not run HTML as a script                                                                  |
| Security headers | Sends HTML with a CSP of `default-src 'self'` and Trusted Types, COOP, COEP and CORP. A header the app already set is kept                                           |
| Prefetching      | Loads the queries and chunks of the next page when a link is hovered or focused for 50 ms, or touched                                                                |
| Browser agents   | Offers every public query and every public, reversible command as a WebMCP tool on `document.modelContext`                                                           |

### The values of the app

`plover()` in `vite.config.ts` takes the values that hold for the whole app. The Worker, the browser and the prerendered pages all read these, and the app writes them nowhere else. An app without pages calls `plover()` with none of the first three.

| Key          | Value                                                                           |
| ------------ | ------------------------------------------------------------------------------- |
| `name`       | The name of the site, shown in titles and link previews                         |
| `theme`      | The theme from `src/theme.ts`                                                   |
| `visibility` | `"owner"`, or the public settings under Rendering and visibility                |
| `optOut`     | What the app goes without, each with its reason, as under Leaving a feature out |
| `sampling`   | Optional: `{ browser }`, the share of the browser's spans and logs that is kept |
| `cloudflare` | Optional: options for the Cloudflare Vite plugin                                |

plover writes their types to `node_modules/.plover/`, which is not committed. `vp dev`, `vp build` and `vp test` write them again, and the `prepare` script writes them on `vp install`, so a fresh clone passes `vp check` before its first build. After an edit to `vite.config.ts`, run `vp run prepare` before `vp check`.

### Leaving a feature out

Every feature of plover is in the app unless `optOut` names it with a reason of at least 8 characters. plover then leaves its code out of the Worker, stops the build at a file that still uses it, and writes the reason to `dist/plover-graph.json`.

| Key     | The app goes without                                                                                                      |
| ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `login` | Signing in with plover. An app whose `pages()` has no `login` must opt out, and Cloudflare Access can still guard the app |

```ts no-check
plover({
  name: "my-app",
  theme,
  visibility: "owner",
  optOut: { login: "Cloudflare Access guards it" },
});
```

An app without `src/app.ts` never has login and writes nothing.

### The app definition

`pages(routes, definition)` in `src/app.ts` takes these keys. The first three are required. An app without pages, such as an API or a background worker, has no `app.ts`.

| Key               | Value                                                                                                       |
| ----------------- | ----------------------------------------------------------------------------------------------------------- |
| `pages`           | One `page(Component, { props, head })` for every route but the catch-all `"/*"`, which the routes must have |
| `notFound`        | The `head` and `view` of the 404 page. `head` is a function, read in the locale of the request              |
| `i18n`            | The catalog from `defineMessages`, whose locales set `lang` and `dir`                                       |
| `shell`           | A component with the slot `page` that wraps every page. It gets the current route as its `route` prop       |
| `prerender`       | The paths to render at build time, such as `["/", "/about"]`. The type check refuses one without a route    |
| `published`       | `true` when every page is rendered ahead of time                                                            |
| `csp`             | `{ image, frame, font }`, the other origins that pages load from                                            |
| `preload`         | `(route) => ...` that loads code a page needs before it can draw, such as a Markdown body in its own chunk  |
| `transitionTypes` | The view transition types of a navigation, from the route before and the route after it                     |
| `login`           | The sign-in page of the app, as in <skill:@r_masseater/plover-skills#sign-in-users>                         |
| `agent`           | An effect that runs once the page is live, as under Questions, toasts and an AI on the page                 |

### Pages and routes

- A page is an `Html.component` whose props come from the route through `props`, so it never subscribes to the router. It keeps its state across navigations while its `key` stays the same, and the default key is the same for every route the page serves.
- `head` gives the title and the description from the route. A head that the page sets from its data wins over it.
- `found: (route) => boolean` answers 404 with `notFound` for a route whose data does not exist, such as an unknown slug.
- A page or component without state is `plain(name, propsSchema, (html, props) => ...)`, and a shell without state is `layout(routes, { name, head?, view: (html, page, route) => ... })`.
- `prefetch: false` goes on a page whose queries need a service the app does not serve, such as one from `Component.provide`. The type check says when. `data-plover-prefetch="off"` stops prefetching for one link.

### Links

The type check refuses a link to a page the app does not have. plover reads the routes from the union that `src/app.ts` imports or exports and passes to `pages()`.

| The link goes to                                      | Written with                                                                                 |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| A page of the app                                     | `Link(html, { href: "/about" })`, or `` href: `/videos/${id}` `` for a number                |
| A page whose address holds text or a query            | `href: hrefOf(AppRoute, AppRoute.Post({ slug }))`, which escapes what an address cannot hold |
| A place on the same page                              | `href: "#top"`                                                                               |
| Another site                                          | `href: url, external: true`, which opens a new tab                                           |
| A file that the page made, in an element made by hand | `DomLink({ href: url, download: "take.webm" })`                                              |

- `ButtonLink` and `WavyLink` take the same `href` and `external`. Write their type as `Parameters<typeof Link>[1]`.
- `href("/about")` checks a path that is made outside a link, and `Parameters<typeof href>[0]` is the type of every path of the app.

### Rendering and visibility

| Situation                                  | Setting                                          | Result                                                                                               |
| ------------------------------------------ | ------------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| The content does not depend on the request | List the path in `prerender`                     | Cloudflare serves the HTML file without running the Worker, and the page still hydrates              |
| Every page is rendered ahead of time       | `published: true`                                | A link loads the next document, which a `Speculation-Rules` header lets the browser prerender        |
| Only some people may open the app          | `visibility: "owner"`                            | `noindex`, a `robots.txt` that disallows everything, and every page through the Worker and its guard |
| Anyone may open the app                    | `visibility: { origin, image, indexed, routes }` | Canonical URL, OGP and JSON-LD on every page, and `sitemap.xml` and `llms.txt` when `indexed`        |

- `visibility` is a value of `plover()`. Its `routes` lists every route path of the app except `/*`, and `image` is the OGP image of the pages that are not prerendered; plover draws one for each prerendered page. `jsonLd` in the `head` of a page extends its JSON-LD.
- A published site whose pages are served from R2 puts the `Speculation-Rules` header on them itself, and its Worker still serves the `/_*` paths.

### Text

Every text that a view or a head shows is a `LocalizedText`. The build fails on a string literal, a template that joins messages, `toLocale*String` and `substring`, and on a prerendered page that shows other text in the `x-pseudo` locale.

| Text                            | Written with                                                                    |
| ------------------------------- | ------------------------------------------------------------------------------- |
| Words of the app                | `messages.text("key", args)`                                                    |
| Numbers, money, dates and lists | `formatNumber`, `formatMoney`, `formatDateTime`, `formatRelative`, `formatList` |
| Text cut to a length            | `truncateGraphemes`                                                             |
| Data, such as a title from D1   | `verbatim`, inside an element with `translate="no"` when a user wrote it        |

### Data on the screen

| Need                                                       | Function                                                                                     |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| Show one value                                             | `shown(html, result, (value) => ...)`                                                        |
| Show a list                                                | `shownList(html, result, { empty, ready })`, where `ready` gets a non-empty array            |
| Use a value only once it is ready, as in a dependent query | `settled(result)` for an `Option`, `settledList(result)` for a list that is empty until then |
| Wait for several queries                                   | `together({ a, b })`                                                                         |

`shown` and `shownList` draw the loading skeleton and the failed state. The app imports `AsyncResult` only as a type, and the build fails on a value import.

### Parts

A view draws only with the parts of `@r_masseater/plover/ui`.

| Group    | Parts                                                                |
| -------- | -------------------------------------------------------------------- |
| Layout   | `Page`, `Stack`, `Cluster`, `Grid`, `Split`, `Surface`               |
| Text     | `Heading`, `Text`, `Link`, `ButtonLink`                              |
| Controls | `Button`, `Dialog`, `Tabs` and the others of the kit                 |
| Choosing | `SearchSelect`, `Listbox`, `Tree`, `CommandPalette`, `Rating`        |
| Writing  | `TextInput`, `TokenInput`, `TriggerMenu`, `PasswordInput`            |
| Dates    | `Calendar` with `CalendarMonths`, `DateRangePicker`, `DateTimeField` |
| Moving   | `Resizable`, `Carousel`, `Stepper`, `Pagination`                     |
| Showing  | `EventTimeline`, `Waterfall`, `ColorPicker`, `ImageCropper`          |
| Lists    | `QueryList`, `Table`, `EmptyState`                                   |
| Notes    | `Callout`, `Markdown`                                                |
| Fields   | `Field`, `Input`, `HiddenInput`, `TextArea`, `NativeSelect`          |
| Forms    | `CommandForm`, `FilterForm`, `ConfirmDialog`, `UndoNotice`           |
| Sidebar  | `SidebarFrame`, `SidebarPanel`, `SidebarItem` and the others         |
| Charts   | `Series`, `PlotCanvas`, `PlotLabel`, `PlotRule`, `PlotColumns`       |
| Scenes   | `Act`, which places a scene written with `act` in a `*.act.ts` file  |

- Every page draws its content inside one `Main(html)`, or `MainRegion(html)` when a scene reaches the edges of the screen.
- A part with a look of its own, such as `Surface`, `Text`, `Link`, `SidebarItem`, `Sticky` or `Visible`, can be laid over a layout part, as in `Stack(Surface(html.section, { padding: "lg" }), { gap: "md" })`. Of two layout parts on one element the outer one wins, so nest elements instead.
- The build fails on an import of a part from `effect/ui/kit` or `@r_masseater/dorvelin`, a bare `html.button`, `html.a`, `html.input`, heading or table element, `.class()`, `.style()`, any style sheet of the app but the one of an act, and a click or key handler on an element such as `div` or `li`.

- The events of the added parts, the behaviors such as drag and resize, `Confirmer` and `trackedByToast` come from `@r_masseater/dorvelin`, which the app then lists in its own dependencies.

### Questions, toasts and an AI on the page

- A command asks the person with `Confirmer` from `@r_masseater/dorvelin` and shows its progress with `trackedByToast`. Every page of plover already provides `Confirmer` and the `Toaster` of `effect/ui/kit` and draws both.
- `agent` in `pages()` runs once the page is live. `agent: registerWebMcp(makeAgent())`, both from `@r_masseater/dorvelin/agent`, lets the AI of the browser read and operate every part next to the tools of the server. An app without `agent` exposes no part. <skill:@r_masseater/dorvelin#let-agent-operate-screen> covers permissions, hidden and secret parts.
- A question with `destructive: true` and a `ConfirmDialog` are answered by a person only.

### Forms and commands

- `Input` and `TextArea` take `label`, a `LocalizedText` or the control that `Field` passes, and `Input` takes `autocomplete`. `Field(html, { label, description, error, control })` marks the control invalid while `error` is `Option.some`.
- `CommandForm(html, { command, fields, submit, onSubmit })` draws one input for each argument of the command named in `fields`. The kind of the input, whether it is required, its longest length and its error texts come from the schema of the argument. It checks the values, moves the focus to the first invalid field, ignores a second submit while the command runs, asks before the page leaves with unsent edits, empties itself when the command succeeds and keeps what was typed when it fails. The app holds no draft and writes no validation.
  - An entry of `fields` is `{ label, description?, placeholder?, autocomplete?, initial?, choices? }`. `choices` names each value of a union of literals, and is required there.
  - An argument without a field is passed in `given`, such as the id of the row that is edited. The type check fails on a required argument that is in neither, and on a field the command does not have. `confirmation` is left out of both, because only `ConfirmDialog` and `UndoNotice` give it.
  - `key` tells two forms of one command on a page apart.

  ```ts no-check
  CommandForm(html, {
    command: RenameTodo,
    given: { id: todo.id },
    fields: { title: { label: messages.text("title"), initial: todo.title } },
    submit: messages.text("save"),
    onSubmit: (args) => TodoMessage.SubmittedRename(args),
  });
  ```

- `FilterForm(html, { onSubmit, children })` only filters what the page shows, such as a search box.
- `DateTimeField` takes a date with a time.
- A command declares its `impact`: `"reversible"`, or `"destructive"` with a `confirmation: confirmationSchema()` argument. Only `ConfirmDialog`, through `onConfirm`, and `UndoNotice`, through `Committed` after five seconds without Undo, give the value it needs.

### Lists of rows

- `QueryList` draws an infinite query as a table that a person sorts, filters, narrows to some columns and loads further. The order and the filters are the `search` of the route, so a reload, the back button and a shared link show the same rows.
- The route and the query share one record of schemas. `sortBy(columns, initial)` is the field `sort`, and `readSort(sort)` gives the server `{ column, descending }`.

  ```ts no-check
  export const ORDER_SEARCH = {
    item: Schema.optionalKey(Schema.String),
    state: Schema.optionalKey(Schema.Literals(["waiting", "shipped"])),
    sort: sortBy(["placed", "total"], "-placed"),
  };

  Orders: Route.make("/orders", { search: ORDER_SEARCH });
  ListOrders: infiniteQueryService<ListOrders>()({ args: ORDER_SEARCH, ... });
  Orders: page(OrdersPage, { props: (route) => ({ route }), head });
  ```

- The page holds the query with `args: ({ props }) => props.route.search`, answers `onMore` with `step.loadMore("orders")`, and draws the list.

  ```ts no-check
  QueryList(html, {
    query: ListOrders,
    result: html.queries.orders,
    routes: AppRoute,
    route: html.props.route,
    label: text("orders"),
    empty: text("noOrders"),
    columns: {
      item: { label: text("item"), cell: (_cell, { item }) => verbatim(item) },
      placed: { label: text("placed"), cell: (_cell, { placed }) => formatDateTime(placed) },
      total: {
        label: text("total"),
        numeric: true,
        cell: (_cell, { total }) => formatNumber(total),
      },
    },
    filters: { item: { label: text("item") } },
    onMore: OrdersMessage.AskedMore(),
  });
  ```

  - The first column names the row and is always shown. Every column that `sortBy` names needs an entry in `columns`.
  - An entry of `filters` is the same as in `fields` of `CommandForm`, without `initial`. A search field that is `true` or `false` cannot be a filter; write it as a union of literals.

### Text that people write

- `Markdown(html, { source, level })` draws Markdown. Its headings start at `level`. HTML in the source shows as text, an address that runs code is dropped, a link to another site gets `rel="ugc nofollow noreferrer"`, and a picture of another site shows its words. Plover has no other way to turn a string into HTML, and the build fails on `innerHTML`.
- `Callout(html, { kind, title, children })` sets a remark apart inside a page. `kind` is `"note"`, `"success"`, `"warning"` or `"danger"`. It is not announced, so show the result of an action with the notice of the command.

### Theme

- `src/theme.ts` sets the colors in OKLCH for `light`, `dark` or both, the extra `tones` of parts, the `series` colors of charts, the radius, the density, the fonts and the heading weight.
- A font other than `system` is drawn from two packages that the app installs as dev dependencies. The build stops and prints the `vp add -D` command when one is missing. The app configures nothing else.
- A font can be a list, as in `body: ["yakuhanjps", "noto-sans-jp"]`. The browser takes each character from the first font that has it, so a font of brackets or of Latin letters comes before the Japanese one.
- The build writes one font file per face and weight with only the characters that it finds in the prerendered pages and in the strings of the app's own scripts, messages included. A character that arrives later, such as one from D1 or an input, loads one small slice of the same face.
- `tone` and `series` take only the names that the theme registers. A color of plover's own palette is written through `tones` from `@r_masseater/plover/ui`, as `tones().primary`.
- The build fails on a text, control or series color below the WCAG 2.2 AA contrast against the page and the card.

### Screens outside the parts

- A scene with a look or a motion of its own, such as a scroll-driven intro, is an act: `foo.act.ts` exports `act({ clock, still, view, play })`, imports a free `foo.css` beside it, and a page places it with `Act(html.section, foo)`. The build plays the act in Google Chrome and ships what it showed as CSS in the colors of the theme, kept in `src/generated/acts/`, which the app commits. <skill:@r_masseater/plover-skills#stage-an-act> covers how to write one and what the build refuses.
- Code that builds DOM by hand, such as a player that redraws on every frame, uses `dom()` and the `Dom` parts (`DomButton`, `DomToggle`, `DomHeading`, `DomLink`, `DomDisclosure`, `DomProgress`, `DomIcon`) and lays them out as a view does, as in `Stack(Surface(dom("section")), { gap: "md" }).children(...)`. It sizes with `place()`, colors data with `paintSeries()` and reads colors for a canvas with `themeColors()`. The build fails on `className`, `classList`, an inline `style` and `createElement` of a control, heading, table or link.
- A scrolling list of tracks with sticky names uses `Timeline`, `TimelineBody`, `TimelineHeads`, `TimelineHead`, `TimelineLanes` and `Playhead`.
- A workspace whose screen deliberately leaves the theme, such as a pixel-art game scene, declares `"plover": { "widget": true }` in its `package.json` and exports a scoped effect that links its own sheet. The app imports that effect, never the sheet.

### Worker, base path and other origins

- `src/entry.server.ts` exists only when the app has HTTP routes or a server file requires a service. The type of `server` says when `layer` is required.
- The Vite `base` is an absolute path and the prefix of `_api`, `_rpc` and `_otlp`. A site under a path of a shared host, such as `example.com/docs`, sets it to `/docs/` and routes the Worker with `routes: [{ pattern: "example.com/docs*", zoneName: "example.com" }]` in place of `domain`.
- `csp` covers the Worker and the `_headers` of prerendered pages alike. `frame` drops COEP, because an embedded player cannot load under it. When a zone rule for pages on R2 needs the same sources, keep them in a library, because one app cannot import another.
- `plover()` keeps only three things under Vitest, the key of each query and command, the values of the app and the inlining of its own package, so the test config keeps the plugin and needs no mode switch. `vp dev` runs the app in workerd with no configuration.

### What else the build checks

The message names the place and the fix. These are the ones to write for from the start.

Run `vp check` before `vp build`. `@r_masseater/msch` turns the lint rules of plover on, and they report every finding in the text, parts, DOM writes, logging, clock and random values, flags and `AsyncResult` of all files at once, with the line and the fix. The build runs the same checks and stops on them even when a comment or a config silences the lint.

| Area             | The build fails on                                                                                                                              |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Files            | A missing `src/icon.svg`                                                                                                                        |
| Pages            | A page without exactly one `<main>` and one `<h1>`, a description and a title of its own                                                        |
| Accessibility    | Any axe rule of WCAG 2.2 AA and the best practices, on the 404 page and the first five pages of each route                                      |
| Media            | An `<img>`, `<video>`, `<iframe>` or outer `<svg>` without a size                                                                               |
| First image      | A first image in `<main>` that is lazy or lacks `fetchpriority="high"`                                                                          |
| Fonts            | A font of the theme whose packages are missing, an `@font-face` without `size-adjust`, an override of its ascent or descent, and `font-display` |
| Direction        | A physical CSS property such as `margin-left` or `text-align: left`                                                                             |
| Script injection | `innerHTML`, `srcdoc`, `document.write` and the others that parse a string, and a `javascript:` address                                         |
| Logging          | `console` in app code. Log with `Effect.log`                                                                                                    |
| Flags            | A `defineFlag({ key, expiresOn, defaultValue })` past `expiresOn`                                                                               |
| Assets           | More than 100,000 files, a file over 25 MiB, or a Worker over 64 MiB                                                                            |
| `_headers`       | Over 100 rules, a line over 2,000 characters, or rules whose values Cloudflare would join                                                       |

A build that passes does not prove that the app works. Prove a change with an end-to-end test of the shape the sample app has.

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

This skill describes [`libs/plover/src`](https://github.com/masseater/plover/tree/170f00f7b1692f86f5266e9d1b06c50dfd9c05fa/libs/plover/src) and [`apps/plover-todo`](https://github.com/masseater/plover/tree/170f00f7b1692f86f5266e9d1b06c50dfd9c05fa/apps/plover-todo).
