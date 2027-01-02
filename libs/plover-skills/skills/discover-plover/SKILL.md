---
name: discover-plover
description: >
  Use when someone asks what plover is, what it does for the person who uses it, why it exists, how
  it differs from TanStack Start or from Effect UI alone, which features it has, or whether a new app should be built with it, and when plover must be explained to a
  person who has never heard of it.
---

# discover-plover

This skill exists to let an AI with no context explain to a person what plover does for them, which decisions it makes on their behalf, where it stops, and which features it has.

plover is the seam between Effect UI and Cloudflare Workers.
A person writes pages, queries, commands and server logic in TypeScript with Effect.
plover builds the browser bundle, the Worker, the calls between them and the telemetry.

It takes over everything apps would otherwise repeat: it splits server code from browser code, serves queries and commands as plain HTTP URLs, renders pages ahead of time into static assets, runs the app as an Alchemy Worker on the same compatibility date in dev and production, stops the build before Cloudflare rejects the output, and measures both sides.
A database, a queue, a cron, a workflow, files and a cache are declared with the official module. The skills of plover carry the owner conventions for each, so the decisions are already made.

The shortest description is Rails for Effect on Cloudflare: it decides what you would otherwise have to decide, and it adds what you would otherwise have to remember to add.
In spirit it is based on Void, the full-stack framework for Workers from VoidZero, with many features added and everything written in Effect. It is masseater's personal project and has no relation to VoidZero, Void or Vite+.

## What it does for a person

A full-stack Effect app on Workers needs a lot of plumbing. plover writes or enforces each piece.

- **Server code stays on the server.** The implementation of a query or command goes in a file named `*.server.ts`. The browser build never contains such a file. Importing one from browser code fails the build with a message that names the file.
- **The browser calls the server with types.** A query or command is declared once, with its schemas, in a module that both sides import. The browser calls it like any other Effect UI query. The arguments, the result and the typed errors keep their types across the network.
- **No endpoints to write.** plover serves every implemented query at `GET <base>_api/<key>` and every command at `POST <base>_api/<key>`, and builds the browser client for them. A query answers with an ETag, so an unchanged result costs a 304. A query whose arguments would make the URL longer than 8 KiB is sent as `POST` to the same path with the arguments in the body, so the size of the arguments never reaches a URL limit. Infinite queries page with a cursor. Streams go over Effect RPC at `<base>_rpc`.
- **The wiring is generated and checked.** The Vite plugin scans `*.server.ts` and writes `src/generated/plover.ts`. The type of `server` then requires the `layer` to provide whatever the server implementations need, so a missing service is a type error.
- **Cloudflare is already set up.** `plover()` turns the app into an Alchemy Worker. There is no `wrangler` file and no Worker entry to write.
- **Pages render on the server and hydrate in the browser.** Pages listed in `prerender` are rendered at build time and served as static assets, without running the Worker.
- **Cloudflare's pitfalls are handled.** The build fails on any output Cloudflare would reject or misread, such as too many or too large assets, a Worker over 64 MiB, or `_headers` rules whose values Cloudflare would join. A tab open across a deploy gets 404 for a deleted asset instead of HTML. Dev, prerender and production share one compatibility date.
- **Failures do not leak.** An unexpected failure in a server implementation is logged on the Worker, and the browser only sees `Internal server error`. A typed failure that the declaration names reaches the browser as the same typed value.
- **Every screen is ready for another language.** Text comes from a typed catalog, numbers, money, dates and lists from `Intl`, and data through `verbatim`. The build fails on a string literal shown as text, on a page that shows untranslated text in the `x-pseudo` locale, and on CSS that names left or right instead of start or end.
- **Every screen shares one design system.** The app sets its colors, fonts, radius and density once in `src/theme.ts`, and the build fails when a text, control or chart color falls below the WCAG 2.2 AA contrast. Screens are drawn only with the layout, text, control, date, tree, table, sidebar and chart parts of `@r_masseater/plover/ui`, and the build fails on a bare HTML control, a class name, an inline style or a style sheet, so no app drifts from the theme. A scene with a look of its own is an act, written in any CSS and JavaScript. The build plays it and ships what it showed as CSS in the colors of the theme. A web font costs one small file per weight, because the build cuts each font down to the characters of the app and loads the rest only when a page shows them.
- **Every app is checked against every state.** App code reads time, randomness and the network only through Effect, so a seed replays a run. `verifyPloverApp` builds the app, calls every service as a visitor, from another site and with broken and generated input, and opens every screen in each locale, color scheme and loading state; a failure prints the seed that replays it. Every check names its invariant, place, contract and a fix in one JSON line, and the build writes the routes, services, tables, outside services and flags to `dist/plover-graph.json`.
- **Everything is measured with no code.** The Worker and the browser record OpenTelemetry traces and logs by themselves. A click and the Worker's work for it share one trace.
- **The dev loop follows the files.** Adding, changing or removing a `*.server.ts` file regenerates the registry and reloads the page.

## Why it exists

Anything can be built now, so a framework is not valuable for the code it saves. It is valuable because a person can ride its author's philosophy and stop weighing small decisions. plover is that philosophy for Effect on Cloudflare.

There is also a gap to fill. Effect UI describes a screen, its queries and its commands, but it has no server half for Workers, and its own HTML server plugin runs in Node. A query or command in Effect UI declares only a key and schemas, which is exactly what an HTTP call needs. plover is the layer that joins them. Without it, each app would hand-write the routes, the handlers, the browser client, the prerender step, the split of the two bundles, the Worker entry and the telemetry, and a mistake in any of them fails at run time.

Measurement is the first requirement. A framework is the one place where tracing can be automatic for every app, so an app that records no spans is a regression in plover.

## The philosophy to ride

plover is deliberately opinionated. The owner is its only user and maintainer, so it takes sides instead of offering options. [`PRINCIPLE.md`](../../../plover/PRINCIPLE.md) says what it is for in the owner's own words.

- Server code lives in a `*.server.ts` file beside the feature that uses it. There is no other place.
- Every definition has one shape: a declaration in a shared module and an implementation exported from a `*.server.ts` file. Every feature follows it.
- An app says what it needs, and plover makes the Cloudflare resource for it. A resource that plover does not make is declared in the stack of the app with the official Alchemy API and the owner's account helpers.
- Every call between browser and Worker is derived from a query or command. There are no hand-written endpoints for the app's own screens.
- Measurement is always on. There is no switch to turn tracing off.
- The runtime is Cloudflare Workers, the UI is Effect UI, the build is Vite, and the deploy is Alchemy.
- A typed failure that is declared is shown to the browser. Anything else is hidden.
- An app writes only what plover cannot decide, such as its page titles, its icons and whether it is public, and the features it leaves out. An app that needs any other setting is a sign that plover should decide, not the app.

When an app needs something that plover should decide, add the decision to plover as an opinion and abstract it as far as it goes. Because there is one user, a change may break the API, and every app moves to the new version together.

## Feature map

What plover itself provides:

- Effect UI pages with server rendering and hydration.
- Queries and commands as REST-style URLs, implemented in `*.server.ts` files, with plain, infinite, streaming and no-result shapes.
- A typed message catalog (`defineMessages`, ICU MessageFormat 2.0 placeholders, plurals and markup) with `Intl` formatters, checked at build time.
- Prerendering of listed pages into static assets.
- A build check of every Cloudflare limit, of the layout shift and first image of each page, and 404 for missing assets.
- A ledger of published routes with 308 redirects and 410 for retired ones, JSON-LD, an OGP image of each prerendered page, `llms.txt`, and WebMCP tools for browser agents: public queries and commands by themselves, and every part on the screen when the app passes `agent` to `pages()`.
- An audit entry for every command, a D1 cap of statements per call, a lifecycle of each person's data with export and erasure, a list of the outside services the app sends data to, notices that cannot leave a non-production Worker, and feature flags that fail the build after they expire.
- The parts of `@r_masseater/plover/ui`. Their events come from `effect/ui/kit`, or from `@r_masseater/dorvelin` for the parts the kit lacks.
- A canvas scene with `Scene`, `SceneHost`, `SceneLoading` and `SceneFallback`: the code that draws sets `data-scene` on the host to `drawn` or `unsupported`, and plover hides the loading text or shows the fallback.
- The source rules of the build in the editor and in `vp check`, turned on by `@r_masseater/msch` in every repository with an app on plover. The app writes no lint setting, and a build stops where msch is missing or too old to turn them on.
- One compatibility date for dev, prerender and production, from `@r_masseater/plover/stack`.
- Generated registry and types in `generated/plover.ts`.
- The app as an Alchemy Worker, with a dev server and a backend-only form that has no pages.
- HTTP routes on the `effect/http` router, passed as `http` to `server`, beside the pages and the derived routes.
- Sign-in with email links and passkeys, and a guard on every request to a private app that also accepts Cloudflare Access.
- Atoms from `effect/reactivity` with one registry and one `Reactivity` shared with the query cache.
- Automatic tracing of the browser and the Worker, linked into one trace.
- An end-to-end test of the sample app on workerd and Chrome.
- A seeded oracle, `verifyPloverApp`, run by every app with pages, with a seeded clock, time zone, `Random` and a faulty HTTP client for unit tests, from `@r_masseater/plover/harness`.
- An app graph in `dist/plover-graph.json` and build failures as JSON lines.
- A theme tuner built from the app by `buildThemeTuner` of `@r_masseater/plover/harness`, where a person moves controls and watches the app's parts and pages repaint in light and dark, and a page of every part of the design system from `@r_masseater/plover/specimen`.

What the skills teach with the official modules, used directly:

- Resources and bindings in the stack: Alchemy, with the owner's account helpers.
- Configuration and secrets: Effect `Config`.
- A database: D1 through drizzle's Effect adapter, with drizzle-kit migrations applied on deploy.
- Background jobs: Cloudflare Queues. Scheduled tasks: cron triggers. Durable processes: `effect/workflow` on Cloudflare Workflows.
- Files: R2. A cache: KV.
- Fresh screens: the queries a command names in `invalidates`, with a push channel for other browsers.

## Where it stops

plover does not provide any of these. Choose another tool or write it yourself.

- Anything outside Cloudflare Workers. Workers support is mandatory and built in.
- A wrapper around an Effect module. Use the official module.
- Generator commands. They are out of scope on purpose.
- React. The UI layer is Effect UI.
- Options for other users. There is one user.

## When to choose it

Choose plover when the app runs on Cloudflare Workers, is written with Effect, and should keep server code beside the code that uses it with types across the network and with traces of both sides.

Choose something else when the app needs React or a runtime other than Workers.

TanStack Start with `createServerFn` has the same idea for React: server functions beside components, deployed to Workers. plover is the same idea for Effect UI, with Effect services instead of server functions, with measurement built in, and with a wider set of decided features.

## Status

- The API is marked experimental and can change in any version. Every app moves with each change, and the upgrade skill lists how.
- The package is `@r_masseater/plover` on npm, and its sample app is `plover-todo` in the masseater/plover repository.
- The sample app has an end-to-end test that builds it, runs the Worker in workerd, drives it with Chrome and checks the traces.

## Explaining it to a person

Use plain words. A person who asks what plover is usually wants to know what they stop doing.

- Say what it is: a framework that lets one person build a web app or an API in Effect, where the screen, the server logic and the measurement live in one project and deploy to Cloudflare.
- Say what they stop doing: writing API endpoints, writing fetch calls and their types, setting up the Worker, and adding tracing.
- Say how: they put server logic in a file whose name ends in `.server.ts`, and plover keeps it off the browser and lets the screen call it as if it were a local function.
- Say what they get without asking: pages rendered on the server or ahead of time, calls typed from end to end, and a trace for every click that reaches into the server.
- Say the limits: Cloudflare only, no React, and an API that changes.

Then give the smallest real example from [how plover works](references/how-it-works.md), and offer to start building.

## Questions people ask

- **Is it like Next.js or Rails?** It is closest to Rails in spirit and to TanStack Start in shape. It has conventions that remove decisions.
- **Do I need to know Effect?** Yes. The screens, services and layers are all Effect.
- **Can it run without Cloudflare?** No.
- **What does the browser download?** The shared declarations and the generated HTTP client. Server implementations and their dependencies are not in the bundle, and the sample app's test checks this.
- **How is it known to work?** plover is built test first. The sample app's test proves the split, the calls, prerendering and the traces from both sides.

This skill describes [`libs/plover/src`](../../../plover/src) and [`apps/plover-todo/src`](../../../../apps/plover-todo/src).
