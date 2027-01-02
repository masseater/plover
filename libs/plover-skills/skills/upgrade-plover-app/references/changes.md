---
description: Lists plover breaking changes newest first with old forms, new forms, and how to locate each in an app. Read when upgrading a plover app.
---

# Breaking changes

Newest first. Each entry names what changed, the old form, the new form and how to find the old form in an app.

## msch turns the lint rules on, and the build needs it

`@r_masseater/plover/oxlint-plugin` has no `lintConfig()`. `@r_masseater/msch` 0.227.0 and later adds the rules by itself in every app and in every workspace that depends on plover and imports it under `src/`, and `vp build` stops in a repository without it.

Old form:

```ts no-check
export default defineConfig({ lint: lintConfig() });
```

New form:

```ts no-check
export default defineConfig();
```

Find it: search for `oxlint-plugin`, and read the version of `@r_masseater/msch` in `pnpm-workspace.yaml`.

## `settledSwipe` answers an `Option`

`settledSwipe` of `@r_masseater/dorvelin/behaviors` returns `Option.none()` when the row goes back, where it returned `null`.

Old form:

```ts no-check
const opened = settledSwipe({ offset, velocity }, sizes);
```

New form:

```ts no-check
const opened = pipe(settledSwipe({ offset, velocity }, sizes), Option.getOrNull);
```

Find it: search for `settledSwipe`.

## Tests run the Worker in cloudflare-runtime, without Miniflare

`verifyPloverApp` and `buildThemeTuner` start the built Worker with `@alchemy.run/cloudflare-runtime`, so plover has no `miniflare` peer. The `worker` and `prepare` options of `verifyPloverApp` take the values of `@r_masseater/kelvorin/worker`.

Old form:

```ts no-check
await verifyPloverApp({
  root,
  app,
  worker: { env: { DB: { type: "d1", id: "db" } } },
  prepare: (miniflare) => migrated(miniflare),
});
```

New form:

```ts no-check
await verifyPloverApp({
  root,
  app,
  worker: { databases: { DB: migrationsFolder } },
  prepare: () => openedDatabase("DB").pipe(Effect.flatMap(filled), Effect.orDie),
});
```

1. Delete `miniflare` from `package.json` and the workspace catalog, and its entry from `msch.dependencies` or `msch.devDependencies` in `vite.config.ts`.
2. Replace a Miniflare that a test starts with `servedWorker` of `@r_masseater/kelvorin/worker`.
3. Start the Worker with `tracedAs: "<service name>"` in place of a tail from `tailWorker`.

Find them: search for `miniflare`, and for `worker:` and `prepare:` next to `verifyPloverApp`.

## The app no longer installs OpenTelemetry

plover records the telemetry of the page with Effect, so it has no `@opentelemetry/*` or `@effect/opentelemetry` peers. The names and attributes of the signals are the same. The scope name of the browser logs is now `plover`.

1. Delete `@opentelemetry/*` and `@effect/opentelemetry` from `package.json` and the workspace catalog, unless the code of the app imports them.
2. Delete the `msch.dependencies` and `msch.devDependencies` entries with `use: ["instrumentation"]` from `vite.config.ts`.
3. In a saved query, replace a scope name that starts with `@opentelemetry/browser-instrumentation/` with the event name, such as `browser.web_vital`.

Find them: search for `opentelemetry` and `instrumentation`.

## A link takes only a page that the app has

`Link`, `ButtonLink`, `WavyLink`, `DomLink` and the `prerender` of `pages()` take only the paths of the routes of the app. An address of another site needs `external: true`, and the link then opens a new tab.

Old form:

```ts no-check
Link(html, { href: AppRoute.print(AppRoute.Why()) });
Link(html, { href: AppRoute.print(AppRoute.Post({ slug })) });
ButtonLink(html, { href: "https://example.com" });
DomLink({ href: recordingUrl }).attrs({ download: "take.webm" });
pages(AppRoute, { prerender: [AppRoute.print(AppRoute.Why())] });
```

New form:

```ts no-check
Link(html, { href: "/why" });
Link(html, { href: hrefOf(AppRoute, AppRoute.Post({ slug })) });
ButtonLink(html, { href: "https://example.com", external: true });
DomLink({ href: recordingUrl, download: "take.webm" });
pages(AppRoute, { prerender: ["/why"] });
```

1. Import the route union in `src/app.ts`, or export it there, and pass it to `pages()` by its name. The build fails when plover cannot tell which value it is.
2. Run `vp build` once, so `src/generated/plover.ts` names the routes, and fix what `vp check` reports.
3. Delete `target` and `rel` next to a link that now has `external: true`.

Find them: `.print(`, `href:` and `prerender` in `src/`.

## Forms, notices and optimistic updates come from the command

A command must declare `notice` and `optimistic`, and every text in its `args` must have a longest length. `CommandForm` draws its inputs from the arguments of the command and no longer takes `dirty` and `children`. Plover shows the end of every command as a toast, rolls a failed one back, and keeps the page when a command fails in a way it did not declare.

Old form:

```ts no-check
export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: Schema.String },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}

CommandForm(html, {
  command: AddTodo,
  submit: messages.text("add"),
  dirty: model.draft !== "",
  onSubmit: ({ fields }) => TodoMessage.SubmittedTitle({ title: fields["title"] ?? "" }),
  children: [Field(html, { label: messages.text("title"), error: model.error, control })],
});
```

New form:

```ts no-check
export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: lineSchema({ max: 120 }) },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: ({ title }) => [ListTodos.patch({}, (todos) => [...todos, title])],
  notice: { success: () => messages.text("added") },
}) {}

CommandForm(html, {
  command: AddTodo,
  fields: { title: { label: messages.text("title") } },
  submit: messages.text("add"),
  onSubmit: ({ title }) => TodoMessage.SubmittedTitle({ title }),
});
```

1. Give each text argument `lineSchema({ max })` or `linesSchema({ max })`. Pick `max` above the longest value already stored, because a longer one can no longer be sent.
2. Write `optimistic: false` where there was no `optimistic`, and `notice: { success: "none" }` only where the screen itself shows the result.
3. A command with `error` also writes `notice.failure`. Delete the toasts, banners and error texts that the app showed for the end of a command, or the person is told twice.
4. Delete the draft, the error and the dirty state of each form from its model. Pass the arguments without a field through `given`.

Find them: `commandService<`, `CommandForm(`, `Toaster` and `onFailure` in `src/`.

## An app without plover's login says so

An app whose `pages()` has no `login` fails the build with `[plover/login/undecided]` until `plover()` opts out of login with a reason of at least 8 characters. The Worker then no longer carries the login code. An app on `pathSiteConfig` changes nothing.

```ts no-check
plover({
  name: "my-app",
  theme,
  visibility: "owner",
  optOut: { login: "Cloudflare Access guards it" },
});
```

Find it: an `src/app.ts` without `login:`.

## The values of the whole app moved into `plover()`

`plover()` in `vite.config.ts` takes `name`, `theme` and `visibility`, and `pages()` no longer takes `site`, `theme` and `visibility`. `"private"` is now `"owner"`. `browserSampleRate` is now `sampling.browser`. The types of the values are written to `node_modules/.plover/`, so the app needs a `prepare` script.

Old form:

```ts no-check
export default defineConfig({ plugins: [plover({ browserSampleRate: 0.5 })] });

export const app = pages(AppRoute, {
  pages: { ... },
  notFound,
  i18n: messages,
  site: { name: "my-app" },
  theme,
  visibility: "private",
});
```

New form:

```ts no-check
import { theme } from "./src/theme.ts";

export default defineConfig({
  plugins: [plover({ name: "my-app", theme, visibility: "owner", sampling: { browser: 0.5 } })],
});

export const app = pages(AppRoute, { pages: { ... }, notFound, i18n: messages });
```

1. Move the values, and drop `as const satisfies Visibility` from a public `visibility`.
2. Files that `vite.config.ts` imports run in Node.js. Import `src/theme.ts` and the modules of its values by relative path.
3. Add this to the `scripts` of the app's `package.json` and run `vp install`: `"prepare": "vp test list --filesOnly"`.
4. Run `vp build` and commit `src/generated/`. Acts are played again once, because the theme is now part of their digest, so this build needs Google Chrome.
5. An app on `pathSiteConfig` passes `name`, `indexed` and `routes` to it, drops `card.name`, and writes `published: true` in `pages()` in place of `pathSitePages(...)`. `pathSiteTheme` is the default theme, and `pathSiteThemeWith` moved to `@r_masseater/cloudflare-site/path-site-config`.

An app without pages keeps `plover()` as it is.

Find it: search for `site:`, `visibility`, `browserSampleRate` and `pathSitePages`.

## Parts write shortcuts with `+` and take only UTC dates

`TokenInput` of `@r_masseater/plover/ui` takes `submitKey` instead of `submitOn`, and writes the shortcut with `+`. `DateRangePicker` no longer takes `required`, which had no effect. `DateTimeField`, `Calendar`, `RangeCalendar`, `DateRangePicker` and `EventTimeline` take a `DateTime.Utc` and refuse a `DateTime.Zoned`. The calendars show and return days at midnight UTC.

Old form:

```ts no-check
TokenInput(html, { props: { value, label, submitOn: "mod-enter" }, onEmit, view });
```

New form:

```ts no-check
TokenInput(html, { props: { value, label, submitKey: "mod+enter" }, onEmit, view });
```

Turn a zoned moment into UTC with `DateTime.toUtc`. For a day on a calendar, pass midnight UTC of that day.

Find it: search for `submitOn`, `DateRangePicker(`, `DateTimeField(`, `Calendar(` and `EventTimeline(`.

## Test helpers and the source map reader left the public entries

`@r_masseater/plover/harness` no longer exports `edgeInstants`, `faults` and `timeZones`, and `@r_masseater/plover/sourcemaps` no longer exports `frameOf`. The harness goes through the edge instants, faults and time zones by itself.

Old form:

```ts no-check
import { edgeInstants, faults, timeZones } from "@r_masseater/plover/harness";
import { frameOf } from "@r_masseater/plover/sourcemaps";
```

New form: remove the import. Write the instants and time zones that a test of your own needs in that test.

Find it: search for `edgeInstants`, `faults`, `timeZones` and `frameOf`.

## `UndoNotice` finishes its command before the page is left

`UndoNotice` takes `busy`, whether the command it guards is running. When the person follows a link while the notice is open, it emits `Committed` at once and goes to the new page after the command has ended. Before, leaving the page dropped the command without a word.

Old form:

```ts no-check
UndoNotice(html, { props: { open, label }, onEmit });
```

New form:

```ts no-check
UndoNotice(html, { props: { open, busy: html.isRunning(ClearTodos), label }, onEmit });
```

The view that holds it now needs `Router.Router | Router.Retry`, as one with a `CommandForm` does.

Find it: search for `UndoNotice(`.

## A stream takes only `rateLimit`

`limits` of a query or command with a stream takes only `rateLimit`. The other keys had no effect on a stream, and the type check now refuses them. A command with a stream writes an audit entry when its stream ends, so classify personal and secret arguments of such a command with `piiStringSchema()`, `secretStringSchema()` or `classified(...)`.

Old form:

```ts no-check
limits: { rateLimit: { requests: 20, window: "1 minute" }, timeout: "25 seconds" },
```

New form:

```ts no-check
limits: { rateLimit: { requests: 20, window: "1 minute" } },
```

`safeHttpClient` reads the whole answer within `timeout` and `maxBytes` before it hands it on. Call a service whose answer is read as a stream through another client.

Find it: search for `stream: true`, `streamQueryService` and `safeHttpClient(`.

## `ApiKeyInput` draws its label

`ApiKeyInput` now shows its label above the field. Its `label` is a message only, no longer the control of a `Field`, and what it returns takes no attributes.

Old form:

```ts no-check
Field(html, {
  label: messages.text("apiKey"),
  description: Option.none(),
  error: Option.none(),
  control: (control) => ApiKeyInput(html, { label: control, apiKey, onChange }),
});
```

New form:

```ts no-check
ApiKeyInput(html, { label: messages.text("apiKey"), apiKey, onChange });
```

A `Cluster` that holds the field next to a button takes `align: "end"`, so that the button lines up with the field and not with the label.

Find it with `grep -rn "ApiKeyInput("`.

## Nothing runs twice, and people are kept apart by id

plover now marks what it ran in D1. A command, a webhook and an outbox message run or arrive once even when the repeat reaches another isolate or comes from another network. `website()` creates the database for the marks by itself, so the next deploy adds `<id>State` to the stack.

A person's rows, audit entries and marks now go by the id that plover's login gave them, not by their address.

### Generate a migration

An app that uses `d1Outbox` or `atomicallyOnce` exports the new table and runs `drizzle-kit generate`, which also adds three columns to `plover_outbox`.

```ts no-check
export const { ploverOnce, ploverOutbox } = ploverTables();
```

Find it with `grep -rn "ploverTables()"`.

### `scopedD1Layer` takes `login`, and `subject` is an id

Old form:

```ts no-check
scopedD1Layer(NotesDb, { binding: env.DB, config: {}, lifecycle });
```

New form:

```ts no-check
scopedD1Layer(NotesDb, {
  binding: env.DB,
  config: {},
  lifecycle,
  login: Option.some(env.PLOVER_LOGIN_DB),
});
```

1. Pass the login database, or `Option.none()` in an app without plover's login.
2. Set `purgeAfterDays` to 1 or more. The Worker does not start with 0.
3. Rows of someone who signed in with plover's login were stored under `owner`, and rows written behind an older `signedInAccess()` under their address. Move them to the `id` of that person in the `user` table of the login database with one `UPDATE` for each table. Rows written through Cloudflare Access stay under `owner`.
4. Old audit entries still hold addresses, because the table is append-only. Nothing needs to change unless someone asks to be erased.

Find it with `grep -rnE "scopedD1Layer\(|purgeAfterDays"`.

### The queue receives `{ id, message }`

Old form:

```ts no-check
const job = yield * Schema.decodeUnknownEffect(Job)(queued.body);
yield * drizzle.db.insert(notes).values(job);
```

New form:

```ts no-check
const { id, message } = yield * Schema.decodeUnknownEffect(outboxMessage(Job))(queued.body);
yield * atomicallyOnce(drizzle)(id, [drizzle.db.insert(notes).values(message)]);
```

`put` can now fail with `OutboxMessageTooLarge`. Deploy the consumer first and let it accept both forms until the old messages are gone.

Find it with `grep -rn "d1Outbox("`.

### `verifiedWebhook` handles the whole route

Old form:

```ts no-check
const body = yield * verifiedWebhook({ secret });
yield * record(body);
return HttpServerResponse.empty({ status: 204 });
```

New form:

```ts no-check
return yield * verifiedWebhook({ secret })(({ id, body }) => record(id, body));
```

It answers the sender itself, so remove the code that catches `WebhookRefused`.

Find it with `grep -rn "verifiedWebhook("`.

### A command ends within 30 seconds

A `commandService` with `limits.timeout` over 30 seconds throws when its module loads. Start a workflow or send a queue message in the command, and let a query show how far it is. A repeat of a command that timed out now gets the real answer instead of another 504, and the answer no longer carries `idempotent-replayed`.

Find it with `grep -rnE "timeout: \"[0-9]+ minutes?\"|idempotent-replayed"`.

### The principal and the audit entry

`Person` of `accessPolicy` has a `user` field next to `email`. The `actor` of an audit entry is `user:<id>`, `owner user:<id>` or `owner`, and `outcome` can also be `refused`.

Find readers with `grep -rnE "plover_audit_log|AuditSink|_tag: \"Person\""`.

### An agent on the screen

`screen_search` no longer opens tabs, menus or dialogs. A step whose value stays as it was ends as `unchanged` instead of `refused`. `agentMarks` on the item of a menu or a list now counts for that item.

Find readers with `grep -rnE "\"refused\"|screen_search"`.

## The outbox gives a list of inserts

`put` of `d1Outbox` returns the inserts as a list, because D1 takes 100 values in one statement and an outbox of more than 50 messages needs several.

Old form:

```ts no-check
yield * atomically([write, yield * outbox.put(messages)]);
```

New form:

```ts no-check
const inserts = yield * outbox.put(messages);
yield * atomically([write, ...inserts]);
```

Find the old form with `grep -rn "d1Outbox("`.

## plover serves every asset as a file

Vite writes an asset under 4 KiB into the CSS or JS as a `data:` URL, and the Content Security Policy of plover's pages refuses a font written that way, so its characters showed in another font. plover now sets `build.assetsInlineLimit` to 0 itself.

1. Remove `assetsInlineLimit: 0` from `build` in the app's `vite.config.ts`, and `build` too when nothing else is left in it.

Find it with `grep -rn "assetsInlineLimit" --include=vite.config.ts`.

## The app installs the fonts of its theme

plover no longer installs the font packages. Its install loses about 190 MB, and an app installs only the packages of the fonts that `src/theme.ts` picks. An app on `system` fonts changes nothing. The build now also writes a file per face and weight with only the characters of the app, so a page loads far fewer font files.

1. Run `vp build`. When a package is missing, it stops with `[plover/theme/fonts]` and prints the command, such as `vp add -D @fontsource-variable/noto-sans-jp @expo-google-fonts/noto-sans-jp`. Run that command.
2. A site that takes `pathSiteTheme` of `@r_masseater/cloudflare-site` installs `@fontsource-variable/roboto-flex`.

Find the apps to change with `grep -rnE "fonts: |pathSiteTheme" --include=theme.ts`.

## The D1 connection and the Worker startup test have their own packages

`drizzleD1Layer` and `withDrizzleD1` moved from `@r_masseater/plover/d1` to `@r_masseater/tarnivel`, and the entry `@r_masseater/plover/worker-startup` moved to `@r_masseater/kelvorin/startup`. Neither package needs plover, so a workspace that used plover only for them drops it. `@r_masseater/like-pattern` is now `@r_masseater/tarnivel/like` and `@r_masseater/tarnivel/column`, and `@r_masseater/d1-test` is now `@r_masseater/kelvorin`. `scopedD1Layer`, `d1Outbox`, `advanceFlow`, `flowStep` and `ploverTables` stay in `@r_masseater/plover/d1`.

Old form:

```ts no-check
import { makeD1 } from "@r_masseater/d1-test";
import { containingPattern } from "@r_masseater/like-pattern";
import { drizzleD1Layer, scopedD1Layer } from "@r_masseater/plover/d1";
import { workerStarts } from "@r_masseater/plover/worker-startup";
```

New form:

```ts no-check
import { makeD1 } from "@r_masseater/kelvorin";
import { workerStarts } from "@r_masseater/kelvorin/startup";
import { scopedD1Layer } from "@r_masseater/plover/d1";
import { drizzleD1Layer } from "@r_masseater/tarnivel";
import { containingPattern } from "@r_masseater/tarnivel/like";
```

1. Add `@r_masseater/tarnivel` with `@effect/sql-d1` where code connects to D1 or searches with `LIKE`, and `@r_masseater/kelvorin` to the dev dependencies where tests use D1, R2 or `workerStarts`. A startup test also needs `@alchemy.run/cloudflare`.
2. Remove `@r_masseater/like-pattern` and `@r_masseater/d1-test`, and replace their names under `permissions` in `pnpm-workspace.yaml`.

Find the old form with `grep -rnE "drizzleD1Layer|withDrizzleD1|worker-startup|d1-test|like-pattern"`.

## The entries export only functions, Effects and Layers

`@r_masseater/plover`, `@r_masseater/cloudflare-site`, `@r_masseater/og-card`, `@r_masseater/d1-test` and `@r_masseater/like-pattern` no longer export types, constants, Schemas or error classes. A function returns each value that apps need, and an app derives a type from the function that takes or returns it.

Old form:

```ts no-check
class AddTodo extends Command.Service<AddTodo>()({ access: Access.owner, ... }) {}
class ListTodos extends Query.Service<ListTodos>()({ access: Access.public, ... }) {}
const link = <Msg>(html: Html.H<Msg>, text: LocalizedText): HtmlElement<Msg, "a"> =>
  Link(html, { href: "/", tone: Tone.primary }).children(text);
```

New form:

```ts no-check
type LocalizedText = ReturnType<typeof verbatim>;

class AddTodo extends commandService<AddTodo>()({ access: ownerAccess(), ... }) {}
class ListTodos extends queryService<ListTodos>()({ access: publicAccess(), ... }) {}
const link = <Msg>(html: Html.H<Msg>, text: LocalizedText): ReturnType<Html.H<Msg>["a"]["attr"]> =>
  Link(html, { href: "/", tone: tones().primary }).children(text);
```

1. Replace `Query.InfiniteService` and `Query.StreamService` with `infiniteQueryService` and `streamQueryService`, `Access.authenticated` with `signedInAccess()`, `Access.policy(...)` with `accessPolicy(...)`, and `msg.plural`, `msg.ordinal` and `msg.select` with `pluralMessage`, `ordinalMessage` and `selectMessage`.
2. Call each value that was a constant, such as `defaultTheme()`, `loginMigrations()`, `compatibility()`, `tracedStackProps()` and `japanPlacement()`. A Schema is returned by a function whose name ends in `Schema`, such as `confirmationSchema()`, `piiStringSchema()` and `versionConflictSchema()`.
3. Export the tables of plover from `ploverTables()`, as in `export const { ploverAuditLog, ploverErasures } = ploverTables();`.
4. Catch an error by its tag with `Effect.catchTag` instead of its class.
5. Derive the remaining types: `HtmlElement<Msg, "div">` is `ReturnType<Html.H<Msg>["div"]["attr"]>`, `VoidHtmlElement<Msg, "img">` is `Html.H<Msg>["img"]`, and `PageMap<typeof AppRoute>` is `Parameters<typeof pages<typeof AppRoute, "private">>[1]["pages"]`.

Find the old form with the type check, which names every import that is gone.

## A public app lists its route paths in `visibility.routes`, and `routes.published.json` is gone

The list of every route path a public app has published moves from the file `routes.published.json`, which the build wrote and checked, into `visibility.routes`, which the type check reads. `pages()` fails to type-check when the app serves a path that `routes` leaves out, and when `routes` holds a path the app no longer serves that is not in `visibility.redirects` or `visibility.gone`. `visibility` must keep its literal types, so declare it with `as const satisfies Visibility` instead of annotating it as `Visibility`. A query whose arguments would make the URL longer than 8 KiB is sent as a `POST` with the arguments in the body; the app does not change for it.

Old form:

```ts no-check
export const VISIBILITY: Visibility = { origin, image, indexed: true };
// routes.published.json: ["/", "/posts/:id"]
```

New form:

```ts no-check
export const VISIBILITY = {
  origin,
  image,
  indexed: true,
  routes: ["/", "/posts/:id"],
} as const satisfies Visibility;
```

1. Copy the array of `routes.published.json` into `visibility.routes`, and delete the file.
2. Write `visibility` as `as const satisfies Visibility`. An app that uses `pathSitePages` passes the array as its `routes` option.
3. Add each route path the type check names, and move each path of a route you removed to `redirects` or `gone`.

Find the old form by searching for `routes.published.json` and for `visibility: Visibility` or `: Visibility =`.

## App code reads time, randomness and the network through Effect, and every UI app passes the oracle

The build fails on `Date.now()`, `new Date()` without arguments, `Math.random()`, `crypto.randomUUID()`, a global `fetch`, `setTimeout` and `setInterval` in app code, also when called through `globalThis`, `self` or `window`. Every failure of a plover build check is now one JSON line per problem with `invariantId`, `file`, `line`, `column`, `problem`, `expectedContract` and `fixExample`. A web font needs a face named `"<family> Fallback"` on a local font with `size-adjust`, `ascent-override` and `descent-override`; the theme's fonts carry it. A page in `x-pseudo` carries `lang="<default locale>-x-pseudo"`. A request is the owner's local call when the host of its URL is local, not its `Host` header. Each app with pages has a `src/oracle.test.ts` next to its `app.ts` that runs `verifyPloverApp` with the workspace and that app.

Old form:

```ts no-check
const now = Date.now();
const id = crypto.randomUUID();
const answer = yield * Effect.promise(() => fetch(url));
```

New form:

```ts no-check
const now = yield * Clock.currentTimeMillis;
const id = yield * (yield * SecureRandom).uuidV4();
const answer = yield * (yield * HttpClient.HttpClient).get(url);
```

1. Replace each call that the `plover:determinism` lines name with the `fixExample` they give.
2. Read build failures as JSON lines, such as with `jq .invariantId`, in scripts that matched their text.
3. Give the first image of every list that opens a page `priority: "high"`.
4. Add `src/oracle.test.ts` as in <skill:@r_masseater/plover-skills#test-plover-app>, list in `knownDefects` only services that die on purpose, and fix every other finding.

## Commands name what they invalidate, D1 for people declares its lifecycle, and the build checks speed and URLs

Every `Command.Service` takes `invalidates`, `scopedD1Layer` takes one options object with `lifecycle`, and `safeHttpClient` takes `hosts`. The build fails on `console` in app code, on an expired `defineFlag`, on an `@font-face` without fallback metrics, on a `<video>`, `<iframe>` or outer `<svg>` without a size, on a first image in `<main>` without `fetchpriority="high"`, and in a public app on a published route that is neither served nor redirected nor gone.

Old form:

```ts no-check
class Ping extends Command.Service<Ping>()({ access: Access.owner, impact: "reversible" }) {}
scopedD1Layer(NotesDb, env.DB, {});
safeHttpClient({ timeout: "5 seconds", maxBytes: 1_000_000 });
console.log("synced", count);
```

New form:

```ts no-check
class Ping extends Command.Service<Ping>()({
  access: Access.owner,
  impact: "reversible",
  invalidates: () => [],
}) {}
scopedD1Layer(NotesDb, {
  binding: env.DB,
  config: {},
  lifecycle: { exportData, eraseData, purgeAfterDays: 30 },
});
safeHttpClient({ timeout: "5 seconds", maxBytes: 1_000_000, hosts: ["api.example.com"] });
yield * Effect.log("synced", count);
```

1. Give each command `invalidates`, the queries it changes, or `() => []`.
2. Pass `scopedD1Layer` `{ binding, config, lifecycle }`, re-export `ploverAuditLog`, `ploverErasures` and `ploverDeletionReceipts` from a `*.table.ts` file, generate a migration, and copy the two append-only triggers of plover's migration into it.
3. Give `safeHttpClient` the hosts it calls, or `"user-supplied"`.
4. Replace `console` in app code with `Effect.log`, `Effect.logWarning` or `Effect.logError`.
5. Give the first image in `<main>` `fetchpriority="high"` and drop its `loading="lazy"`, and give each `<video>`, `<iframe>` and outer `<svg>` a width and height or a `viewBox`.
6. In a public app, build once and commit `routes.published.json`.
7. Set `PLOVER_DELIVERY=live` in the production stack of an app that sends notices through `Notifier`.

Find the old forms by running the type check and the build, which name each one.

## Every query and command names who may call it, runs under limits, and errors are RFC 9457 problems

Each `Query.Service`, `Query.InfiniteService`, `Query.StreamService` and `Command.Service` of plover takes `access`, and the type check fails on a declaration without it. The Worker checks it on REST, RPC and server rendering and answers a refused call with a 401 or 403 problem. A typed failure is a 422 `application/problem+json` whose `failure` holds the encoded error, and every other error answer of the Worker is a problem with `traceId`. An app declares its services with plover's `Query` and `Command`, never those of `effect/ui`.

Old form:

```ts no-check
import { Query } from "effect/ui";
export class LoadDay extends Query.Service<LoadDay>()("LoadDay", { args, success }) {}
export class ListTodos extends Query.Service<ListTodos>()({ success }) {}
```

New form:

```ts no-check
import { Access, Query } from "@r_masseater/plover";
export class LoadDay extends Query.Service<LoadDay>()({ access: Access.public, args, success }) {}
export class ListTodos extends Query.Service<ListTodos>()({ access: Access.owner, success }) {}
```

1. Import `Query` and `Command` from `@r_masseater/plover` and delete the key string; the class name is the key.
2. Give each declaration `access`: `Access.public` for data anyone may read, `Access.owner` for an owner-only app, `Access.authenticated` or `Access.policy(schema, allows)` for signed-in people.
3. A client that read a 422 body as the error itself reads its `failure` field.
4. Give every `Query.Service` whose `success` is an array `maxItems`, the most items it can answer. Move a list without such a bound to `Query.InfiniteService`.
5. Give a command that runs longer than 10 seconds `limits: { timeout }`, and one whose arguments exceed 256 KiB `limits: { maxBodyBytes }`.
6. Replace any `innerHTML`, `insertAdjacentHTML` or `javascript:` address in browser code with parts of `@r_masseater/plover/ui`; pages now forbid them through Trusted Types and the build fails on them.
7. Expect people signed in with plover's login to sign in once more: the session cookies are now `__Host-plover.*`.
8. Move each `SecretString` out of a declaration's `success`, `error` and `page`; such a module now throws when it loads.

Find the old forms with `grep -rn 'from "effect/ui"' src` and by running the type check, which names each declaration without `access`.

## Pages are built from accessible parts, and destructive commands ask first

Every page draws its content in one `Main`, and plover's frame adds the skip link, the offline notice and the reduced-motion rule. axe runs every rule of WCAG 2.2 AA and the best practices on the laid-out pages at build time. Fields are named and forms are `CommandForm` or `FilterForm`. `shown` and `shownList` draw the loading and failed states themselves, and the failed state and the failed page name the trace id of the request. A command declares `impact`, and a destructive one needs a `Confirmation` that only `ConfirmDialog` and `UndoNotice` give. The build or the type check fails on each old form below.

Old form:

```ts no-check
Page(html).children(SkipLink(html), html.div.attr("id", "content").on("click", Clicked()).children(...));
Label(html).children(text("title"), Input(html, { props: { value } }));
Form(html, { onEmit, view: (form) => form.root(html.form).children(...) });
shown(result, { loading: () => Loading(html), failed: () => Failed(html), ready });
shownList(result, { loading, failed, empty: () => Empty(html), ready });
Loaded(html, result, ready);
class RemoveTodo extends Command.Service<RemoveTodo>()({ args: { title: Schema.String }, ... }) {}
pages(AppRoute, { ..., error: FailedPage });
```

New form:

```ts no-check
Main(html).children(Button(html, { onPress: Clicked() }), ...);
Field(html, { label: text("title"), description: Option.none(), error, control: (control) =>
  Input(html, { label: control, autocomplete: "off", name: "title", value, onUpdate }) });
CommandForm(html, { command: AddTodo, submit: text("add"), dirty, onSubmit, children: [...] });
FilterForm(html, { onSubmit: Submitted(), children: [...] });
shown(html, result, ready);
shownList(html, result, { empty: text("none"), ready });
class AddTodo extends Command.Service<AddTodo>()({ impact: "reversible", args: { title: Schema.String }, ... }) {}
class RemoveTodo extends Command.Service<RemoveTodo>()({
  impact: "destructive",
  args: { title: Schema.String, confirmation: Confirmation },
  ...
}) {}
ConfirmDialog(html, { open, title, description, confirm, onConfirm: (confirmation) => Confirmed({ confirmation }), onCancel: Cancelled() });
UndoNotice(html, { props: { open, busy: html.isRunning(ClearTodos), label }, onEmit: { Undone: () => Undid(), Committed: ({ confirmation }) => Committed({ confirmation }) } });
pages(AppRoute, { ... });
```

1. Wrap each page's content in one `Main(html)`, delete the app's own skip link and `id="content"`, and move every click or key handler from a structural element to a `Button` or `Link`.
2. Replace `Label` with `Field`, give every `Input` and `TextArea` a `label`, and give every `Input` an `autocomplete` token. A value the form sends but the person does not edit is a `HiddenInput`.
3. Replace each form that runs a command with `CommandForm`, and each search or filter form with `FilterForm`. Pass `dirty` while the form holds input the person has not sent.
4. Call `shown(html, result, ready)` and `shownList(html, result, { empty, ready })`, delete the app's loading and failed views and their messages, use `settledList` where a list should read as empty until it is ready, and wrap a `shown` that must give an array in `Array.ensure`.
5. Add `impact: "reversible"` to every command whose change can be undone. Give a command that deletes or overwrites for good `impact: "destructive"` and a `confirmation: Confirmation` argument, and send it from `onConfirm` of a `ConfirmDialog`, or from `Committed` of an `UndoNotice` when the person should be able to take it back for five seconds.
6. Delete `error` from `pages()`. plover shows `FailedPage` with the trace id.

Find the old forms with `grep -rn 'SkipLink\|Label(\|Loaded\|error: \|Form(html' src` and by building the app; the type check names each command without `impact`.

## Screens are drawn only with the design system of plover

An app with pages passes `theme`, made by `defineTheme` from `@r_masseater/plover/theme` in `src/theme.ts`, to `pages()`, and draws every screen with the parts of `@r_masseater/plover/ui`. `@masseater.dev/effect-ui` is gone, plover no longer adds Tailwind, and `site` holds only `name`. The build fails on an import of `effect/ui/kit` or `@r_masseater/react-ui`, a bare control, heading, table or link element, `.class()`, `.style()`, `className`, `classList` and inline `style` on a DOM node, a style sheet the app imports and any style sheet under `src/`, and on a theme color below the WCAG 2.2 AA contrast.

Old form: `import { Button, Table } from "@masseater.dev/effect-ui"`, `html.div.class("flex gap-4")`, `src/styles.css` with `@import "tailwindcss"`, `site: { name, themeColor, colorScheme }`.

New form: `Button(html, { variant, props })`, `Cluster(html.div, { gap: "md" })`, `Stack(Surface(html.section, { padding: "lg" }), { gap: "md" })`, `Table(html, { label, children })`, `Text(html.p, { size: "sm", quiet: true })`, `Series(html.rect, { series: "income" })`, a theme with `tones` and `series` for the app's own colors, `Tone.primary` from `@r_masseater/plover/ui` for a color of plover's palette, and `site: { name }`.

1. Write `src/theme.ts` with the colors of the old style sheet as OKLCH values, the app's extra colors as `tones` and chart colors as `series`, and pass `theme` to `pages()`.
2. Replace every `.class()` with the part that has that look, and every bare element the build reports with its part, such as `Link` for `html.a` and `Heading` for `html.h2`.
3. Delete `src/styles.css`, `tailwindcss`, `@tailwindcss/vite`, `@masseater.dev/effect-ui`, `@r_masseater/react-ui` and `tailwind-merge` from the app.
4. Write a color of plover's palette as `Tone.<name>` from `@r_masseater/plover/ui`, such as `Link(html, { href, tone: Tone.primary })`, and a color of the app's theme by its name.
5. Rebuild DOM that code builds by hand with `dom()`, the `Dom` parts and the layout parts, replace each `style` write with `place()`, `paintSeries()` or `sizeSidebar()`, and read canvas colors with `themeColors()` instead of a CSS variable of the old sheet. The build fails on `className`, `classList`, an inline `style`, `setAttribute("class")`, `setAttribute("style")` and `createElement` of a control, heading, table or link.
6. Only a workspace whose screen deliberately does not follow the theme, such as a pixel-art game scene, keeps its sheet, declares `"plover": { "widget": true }` in its `package.json` and exports a scoped effect that links the sheet.

Find the old form with `grep -rn '\.class(\|effect-ui\|styles.css\|className\|classList\|\.style\.' src`.

## Screen text, numbers and dates go through a typed catalog

`pages()` requires `i18n`, a catalog from `defineMessages`, and every text a page shows is a `LocalizedText`: a message from the catalog, a value from a format function, or data passed through `verbatim`. `Site.lang` is gone, because the catalog's locales decide `lang` and `dir`. `PageHead` takes `LocalizedText`, `notFound.head` is a function, and `MagicLinkLogin` and `LoginButton` take no `lang`. The `@masseater.dev/effect-ui` parts that took a string label, such as `ColumnHeading`, take `LocalizedText`.

Old form:

```ts no-check
const SITE = { name: "<name>", lang: "ja", themeColor: "#18181b", colorScheme: "light dark" } as const;
const TEXT = { empty: "まだありません" } as const;

export const app = pages(AppRoute, {
  notFound: { head: { title: "見つかりません", description: "..." }, view: NotFoundHeading },
  site: SITE,
  ...
});

html.p.children(TEXT.empty);
html.p.children(`${count} 件`);
html.time.children(date.toLocaleDateString("ja-JP"));
html.h1.children(item.title);
```

New form:

```ts no-check
export const messages = defineMessages({
  locales: ["ja"],
  defaultLocale: "ja",
  messages: {
    notFoundTitle: { ja: "見つかりません" },
    notFoundDescription: { ja: "..." },
    empty: { ja: "まだありません" },
    count: { ja: "{$count} 件" },
  },
});

export const app = pages(AppRoute, {
  notFound: {
    head: () => ({
      title: messages.text("notFoundTitle"),
      description: messages.text("notFoundDescription"),
    }),
    view: NotFoundHeading,
  },
  i18n: messages,
  site: { name: "<name>", themeColor: "#18181b", colorScheme: "light dark" },
  ...
});

html.p.children(messages.text("empty"));
html.p.children(messages.text("count", { count }));
html.time.children(formatDateTime(utc, { timeZone: "Asia/Tokyo", dateStyle: "medium" }));
html.h1.attr("translate", "no").children(verbatim(item.title));
```

Call `messages.text` while a view or a head runs, never at module level: a module constant that holds text becomes a function. A message with links or emphasis uses markup, `{#link}…{/link}`, and `messages.rich(key, args)` gives its parts. Format numbers with `formatNumber`, money with `formatMoney`, dates with `formatDateTime` (`dateStyle` and `timeStyle`, or the fields `year`, `month`, `day`, `weekday`, `hour` and `minute`), relative times with `formatRelative`, lists with `formatList(items, Intl.ListFormatOptions)`, and cut text with `truncateGraphemes`. Mark user content, names and code with `translate="no"`.

The build fails on:

- `plover/i18n-only/raw-text`: a string literal or template as a child or a label.
- `plover/i18n-only/joined-text`: a template that joins messages; give the message a placeholder instead.
- `plover/i18n-only/date-format`: `toLocaleString`, `toLocaleDateString` and the other locale methods.
- `plover/i18n-only/cut-text`: `substring` and `substr` on shown text.
- A prerendered page that shows a letter outside a message, a format function, `verbatim` or a `translate="no"` element when it renders in the `x-pseudo` locale. The message names the page and the text.
- A physical CSS property in the bundled stylesheet, such as `margin-left`, `left` or `text-align: left`; use the logical one, such as `margin-inline-start`, `inset-inline-start` or `text-align: start`.

Find it: `vp check` reports every string passed where `LocalizedText` is required; build the app for the rest.

## The app's files moved from src/app/ to src/

plover reads `app.ts`, `entry.server.ts`, `styles.css` and `icon.svg` from `src/` and writes the generated module to `src/generated/plover.ts`, because an app is a module tree and `src/app/` is a layer name that the layered-tree rule rejects.

Old form: `src/app/app.ts`, `src/app/entry.server.ts`, `src/app/styles.css`, `src/app/icon.svg`, `src/app/generated/plover.ts`, imported as `#/app/generated/plover.ts`.

New form: `src/app.ts`, `src/entry.server.ts`, `src/styles.css`, `src/icon.svg`, `src/generated/plover.ts`, imported as `#/generated/plover.ts`.

Find it: `ls src/app`; the build fails without `src/icon.svg`.

## The website is created with plover's website

`website` from `@r_masseater/plover/stack` creates the Vite Worker with the compatibility date and flags, `notFoundHandling`, Workers Logs and Traces, and Logpush. The build fails when `alchemy.run.ts` calls `Website.Vite` or `Website.StaticSite`.

Old form:

```ts no-check
Website.Vite("Web", {
  compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
  logpush: true,
  assets: { notFoundHandling: "404-page" },
  env,
});
```

New form:

```ts no-check
website("Web", { env, limits: { cpuMs: 100 } });
```

`limits.cpuMs`, the CPU time after which Cloudflare stops a request, is required.

Find it: build the app; the error names `alchemy.run.ts`.

## pages() takes the routes and a page per route

`pages(routes, definition)` takes the routes first and one `page(Component, { props, head })` for each route but the catch-all in `pages`. The root component, `head` as one function of the route, and the `/404` route are gone: each page gives its own head, `notFound` holds the 404 page, and a layout shared by every page is a `shell` with the slot `page`. plover prefetches the next page's queries from these components on hover, focus and touch.

Old form:

```ts no-check
export const app = pages({
  root: App,
  routes: AppRoute,
  head: (route) => AppRoute.match(route, { Home: () => home, NotFound: () => missing, Unknown: () => missing }),
  ...
});
```

New form:

```ts no-check
export const app = pages(AppRoute, {
  shell: AppShell,
  pages: { Home: page(HomePage, { head: () => home }) },
  notFound: { head: missing, view: (html) => NotFoundHeading(html) },
  ...
});
```

Find it: search for `pages({`. A view function becomes an `Html.component`; a page that provides its own queries' services with `Component.provide` passes `prefetch: false`.

## Queries are shown through shown and shownList

A view shows a query with `shown` or `shownList` from `@r_masseater/plover`, which require a function for every state. A list needs `empty` too. The build fails when a file of the app imports `AsyncResult` from `effect/reactivity` as a value.

Old form:

```ts no-check
AsyncResult.match(html.queries.todos, {
  onInitial: () => Loading(html),
  onFailure: () => Failed(html),
  onSuccess: ({ value }) => TodoList(html, value),
});
const overview = AsyncResult.value(queries.money);
const both = AsyncResult.all({ money: queries.money, records: queries.records });
```

New form:

```ts no-check
shownList(html.queries.todos, {
  loading: () => Loading(html),
  failed: () => Failed(html),
  empty: () => NoTodos(html),
  ready: (todos) => TodoList(html, todos),
});
const overview = settled(queries.money);
const both = together({ money: queries.money, records: queries.records });
```

Find it: build the app; the error names the file.

## The build checks accessibility and image sizes

The build fails when a prerendered page or the 404 page breaks an axe rule, such as an image without `alt`, an input without a label or a link without a name, or has an `<img>` without `width` and `height`. Color contrast is not checked, because the build has no layout.

Old form: `html.img({ src })`, `html.input({ id })`.

New form: `html.img({ src, alt, width, height })`, and an input inside a `label` or named by `aria-label`.

Find it: build the app; the error names the page, the rule and the element.

## pages() requires what every app needs

`pages()` requires `site`, `head`, `error` and `visibility`, and the routes need a catch-all `"/*"` route. plover writes the head itself from them: the title, the description, `lang`, `theme-color`, `color-scheme`, the icon links, the manifest link, `noindex` for a private or unindexed app, and the canonical URL and OGP for a public one. It serves `/robots.txt`, `/manifest.webmanifest`, `/sitemap.xml` for an indexed app and `/_health`, and makes every icon from `src/app/icon.svg` at build. The build fails when a prerendered page or the 404 page has no title or description, or does not have exactly one `<h1>`, or when two pages share a title.

Old form:

```ts no-check
export const app = pages({ root: App, routes: AppRoute });
// the root component sets head: ({ model }) => headOf(model.route)
// public/favicon.ico, public/icon.svg, public/apple-touch-icon.png
```

New form:

```ts no-check
export const app = pages({
  root: App,
  routes: AppRoute,
  site: { name: SITE_NAME, lang: "ja", themeColor: "#18181b", colorScheme: "light dark" },
  head: (route) =>
    AppRoute.match(route, {
      Home: () => ({ title: SITE_NAME, description: "..." }),
      NotFound: () => ({ title: "見つかりません", description: "..." }),
      Unknown: () => ({ title: "見つかりません", description: "..." }),
    }),
  error: FailedPage,
  visibility: "private",
});
// src/app/icon.svg
```

Delete the root component's `head` and the app's `head.ts`, unless a page sets a head from its data, which still wins over plover's. Move `public/icon.svg` to `src/app/icon.svg` and delete the other icons in `public/`. A public app passes `visibility: { origin, image, indexed }`. `FailedPage` comes from `@masseater.dev/effect-ui`.

Find it: search for `pages({` whose argument has no `site`.

## Queries and commands take no key

A query's or command's key is its class name. plover's Vite plugin writes it in at build and test time, so `Query` and `Command` come from `@r_masseater/plover` and the declaration has no key string. The call URL becomes `<base>_api/<ClassName>`, and two queries or commands with one class name fail the build.

Old form:

```ts no-check
import { Query } from "effect/ui";

export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

New form:

```ts no-check
import { Query } from "@r_masseater/plover";

export class ListTodos extends Query.Service<ListTodos>()({
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

Tests and trace queries that expect `/_api/todo/ListTodos` or a span named `todo/ListTodos` expect `/_api/ListTodos` and `ListTodos`.

Find it: search for `.Service<` with a string as the first argument, and for `from "effect/ui"` imports of `Query` or `Command` in files that declare one.

## The website takes plover's compatibility settings

`vp dev`, the prerender run and the deployed Worker use one compatibility date. A stack that creates the website with `Website.Vite` passes `compatibility` from `@r_masseater/plover/stack`.

Old form:

```ts no-check
Website.Vite("Web", { compatibility: { flags: ["global_fetch_strictly_public"] }, env });
```

New form:

```ts no-check
import { compatibility } from "@r_masseater/plover/stack";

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

1. Move the root component out of `src/app/app.ts`, for example to `src/app/root.ts`, and write the new `app.ts` with `pages` from `@r_masseater/plover`.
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

Find it: search for `serve(` imported from `@r_masseater/plover/worker`.
