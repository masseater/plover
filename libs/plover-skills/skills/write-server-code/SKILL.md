---
name: write-server-code
description: >
  Use when adding or changing a query or command in a @r_masseater/plover app: declaring it in a
  module the browser can import, implementing it with toLayer in a *.server.ts file, giving the
  Worker the services the implementation needs through the layer of server, reading Cloudflare
  bindings, returning typed errors, and choosing between a plain, an infinite, a streaming and a
  no-result call, with the URL and status codes each one uses. A new app is created first.
---

# write-server-code

This skill exists to let an AI put server logic beside the screen that uses it, keep it out of the browser bundle, and call it from the browser with types, without writing an endpoint or a fetch call.

A query reads data and a command changes it. Both are Effect UI services. The browser and the Worker share the declaration, and only the Worker holds the implementation.

Split the work into two files.

| File                             | Holds                                              | Seen by            |
| -------------------------------- | -------------------------------------------------- | ------------------ |
| A module such as `list-todos.ts` | The `queryService` or `commandService` declaration | Browser and Worker |
| A file ending in `.server.ts`    | The `toLayer` call that implements it              | Worker only        |

## Declare it

```ts no-check
import { ownerAccess, queryService } from "@r_masseater/plover";
import { Schema } from "effect";

export class ListTodos extends queryService<ListTodos>()({
  access: ownerAccess(),
  success: Schema.Array(Schema.String),
  maxItems: 200,
  staleTime: 0,
}) {}
```

Every query and command names who may call it with `access`, and the type check fails on one without it. The Worker checks it before the implementation runs, on every path: REST, RPC and server rendering.

| `access`                       | Admits                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------- |
| `publicAccess()`               | Everyone                                                                                          |
| `signedInAccess()`             | A signed-in person or the owner                                                                   |
| `ownerAccess()`                | The owner: a valid Cloudflare Access token, an allowed login, or a request to `localhost`         |
| `accessPolicy(schema, allows)` | A signed-in principal and arguments that fit `schema` for which `allows(principal, args)` is true |

A refused call answers 401 when nobody is signed in and 403 otherwise. The implementation reads the admitted principal with `yield* authorized`.

A query whose `success` is an array names `maxItems`, and the type check fails without it. An answer with more items is a defect, so a list that can grow past a known bound is a `infiniteQueryService` instead.

Every service runs under limits that `limits` can change: `timeout` (10 seconds, then 504), `rateLimit` (`{ requests: 120, window: "1 minute" }` for each client address and service, then 429 with `Retry-After`), `maxBodyBytes` (256 KiB of arguments, then 413) and `maxQueries` (50 D1 statements in one call, then a defect; the audit entry does not count). A call that reads a row per item of a list reaches `maxQueries`; read the list in one statement instead of raising it. Raise `timeout` for a call that waits on a model or another slow service, as in `limits: { timeout: "25 seconds" }`. A command takes at most 30 seconds, and a declaration with more throws when its module loads: Cloudflare stops a Worker 30 seconds after the browser leaves, so a longer command could end halfway. Let such a command start a workflow or send a queue message, and let a query show how far the work is. A query or command with a stream takes only `rateLimit`, because it answers for as long as it has something to say. Its arguments are always held to 256 KiB.

A command takes `args`, says whether its change can be undone with `impact`, and lists the queries it invalidates in `invalidates`, and the type check fails without it. A command that changes nothing a query reads says so with `invalidates: () => []`. When it finishes, plover records who called it, its arguments with personal and secret fields redacted, its trace id and its outcome as a `plover.audit` log, and in the audit table of a D1 app. The outcome is `succeeded`, `failed`, `died`, `interrupted` for one that was stopped before it finished, or `refused` for a call that `access` or the rate limit turned away. A command with a stream is recorded when its stream ends. A refused call is recorded once a minute for each client address and command, at most 60 a minute in one isolate, without its arguments. When the audit table cannot be written, the command keeps its result, and an error log names the trace whose `plover.audit` line holds the entry. A `"destructive"` command, such as one that deletes, takes a `confirmation: confirmationSchema()` argument, whose value only `ConfirmDialog` and `UndoNotice` give.

```ts no-check
import { commandService, confirmationSchema, lineSchema, ownerAccess } from "@r_masseater/plover";

export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: lineSchema({ max: 120 }) },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: ({ title }) => [ListTodos.patch({}, (todos) => [...todos, title])],
  notice: { success: () => messages.text("added") },
}) {}

export class RemoveTodo extends commandService<RemoveTodo>()({
  access: ownerAccess(),
  impact: "destructive",
  args: { title: lineSchema({ max: 120 }), confirmation: confirmationSchema() },
  success: TodoMessage,
  invalidates: () => [ListTodos],
  optimistic: false,
  notice: { success: () => messages.text("removed") },
}) {}
```

Every text in the `args` of a command has a longest length, and a declaration without one throws when its module loads. `lineSchema({ max })` is one line and `linesSchema({ max })` several. Both refuse a blank text unless `allowBlank: true`. Any other string schema needs `Schema.isMaxLength`. The form, the browser and the Worker all check with this one schema, so write no validation of your own.

`notice` and `optimistic` are required, so a command never ends in silence by accident.

| Key              | Value                                                                                                       |
| ---------------- | ----------------------------------------------------------------------------------------------------------- |
| `notice.success` | `(args, done) => text`, shown once the command is done, or `"none"` when the screen itself shows the result |
| `notice.failure` | `(failure, args) => text` for a failure declared in `error`. Required with `error`, and refused without it  |
| `optimistic`     | The patches the screen shows before the answer, or `false` to wait for it                                   |

Plover shows both as toasts. A failure stays until the person closes it and carries the trace id, its optimistic patches are rolled back, and the page goes on. A failure outside `error` is told in plover's own words. Write no toast, no banner and no message for the end of a command.

The class name is the key. plover writes it in at build time, so the declaration has no key string. The key is the last part of the call's URL, `<base>_api/AddTodo`, and the name of the Worker's span. Two queries or commands with one class name fail the build.

Never name this module `*.server.ts`. The browser must be able to import it.

## Implement it

Create a `.server.ts` file next to the code that uses the declaration. Call `toLayer` and export the result as a `const`.

```ts no-check
import { Effect } from "effect";

import { AddTodo, ListTodos, TodoMessage } from "#/entities/todo/index.ts";

import { TodoStore } from "./todo-store.ts";

export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return () => store.list;
  }),
);

export const AddTodoLive = AddTodo.toLayer(
  Effect.gen(function* build() {
    const store = yield* TodoStore;
    return ({ title }: Readonly<{ title: string }>) =>
      store.add(title).pipe(Effect.as(TodoMessage.AddedTodo({ title })));
  }),
);
```

The plugin reads every `*.server.ts` and `*.server.tsx` file under `src/` except the Worker entry. It needs two things from each.

- The service is imported by name, as in `import { AddTodo } from ...`. A namespace import does not work.
- The `toLayer` call sits inside an exported `const`.

You write no registration. The plugin writes `src/generated/plover.ts` and the Worker uses it.

## Give the Worker what the implementation needs

`toLayer(Effect.gen(...))` may require other services, such as `TodoStore`. Provide them in the `layer` that `server` takes in `src/entry.server.ts`. While no server file requires anything, the app needs no `entry.server.ts`.

```ts no-check
export const worker = server({ layer: TodoStore.layer });
```

The type of `layer` is computed from the generated registry. If an implementation requires a service that `layer` does not provide, `server` stops type-checking. Fix the layer. Do not cast it.

## Read Cloudflare bindings

Import `env` from `cloudflare:workers` inside the server file. plover adds no binding layer.

```ts no-check
import { env } from "cloudflare:workers";

export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    const todos = env.DB.prepare("select title from todo");
    return () =>
      Effect.promise(() => todos.all<{ title: string }>()).pipe(
        Effect.map(({ results }) => results.map(({ title }) => title)),
      );
  }),
);
```

Declare the binding in the app's Alchemy stack, in the deploy use case of a new app. Check the cost of any new binding against the Cloudflare cost rules before you use it.

## Return a typed error

Declare the error schema on the service. The failure of the implementation then reaches the browser as the same typed value.

```ts no-check
export class TitleTaken extends Schema.TaggedError<TitleTaken>()("TitleTaken", {
  title: Schema.String,
}) {}

export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { title: lineSchema({ max: 120 }) },
  success: TodoMessage,
  error: TitleTaken,
  invalidates: () => [ListTodos],
  optimistic: false,
  notice: {
    success: () => messages.text("added"),
    failure: ({ title }) => messages.text("titleTaken", { title: verbatim(title) }),
  },
}) {}
```

Fail with it in the implementation as with any Effect failure. Anything the implementation throws or dies with that is not in the declared error is logged on the Worker, and the browser only receives `Internal server error`. Do not put secrets or stack traces in a typed error, because it crosses the network.

A command that saves an edit made on an older copy fails with `expectVersion(expected, current)`, a `VersionConflict` error that the Worker answers with 409 and the browser receives as the typed error. Declare it in `error` next to the others as `versionConflictSchema()`.

## Mark personal and secret fields

Give a field that holds personal data `piiStringSchema()` and one that holds a credential `secretStringSchema()`, or wrap another schema in `classified("pii")` or `classified("secret")`. A pii field reaches the browser but reads `[REDACTED]` in the problem the Worker answers and wherever `redactBySchema(schema)` is applied before logging. A declaration whose `success`, `error` or `page` holds a secret field throws when its module loads, so keep secrets in the server code that uses them. So does one whose `error` holds a pii field that cannot take the text `[REDACTED]`, such as a number.

## Pick the call shape

The shape follows the declaration. You do not choose it anywhere else.

| Declaration                               | Implementation returns   | HTTP form                                                                                                                         |
| ----------------------------------------- | ------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `queryService`                            | An `Effect` of the value | `GET <base>_api/<key>?args=<json>`, revalidated with an ETag; `POST` with the arguments in the body when the URL would pass 8 KiB |
| `infiniteQueryService`                    | An `Effect` of one page  | `GET <base>_api/<key>?args=<json>&cursor=<json>`                                                                                  |
| `commandService` with a result            | An `Effect` of the value | `POST <base>_api/<key>` with the arguments as the JSON body                                                                       |
| `commandService` whose success is a no-op | An `Effect` of nothing   | `POST <base>_api/<key>`, answered with 204                                                                                        |
| `streamQueryService` or a stream command  | A `Stream`               | Effect RPC at `<base>_rpc`, one element at a time                                                                                 |

The implementation of an infinite query takes the arguments and the cursor, as Effect UI declares it.

```ts no-check
export class Feed extends infiniteQueryService<Feed>()({
  access: publicAccess(),
  args: { room: Schema.String },
  page: FeedPage,
  items: (page) => page.items,
  key: String,
  cursor: Schema.Finite,
  next: (page) => Option.fromUndefinedOr(page.next),
}) {}

export const FeedLive = Feed.toLayer(
  Effect.succeed(({ room }, cursor) =>
    store.page(
      room,
      Option.getOrElse(cursor, () => 0),
    ),
  ),
);
```

What each answer means, so a person can read it in the browser's network panel or with curl:

- 200 with JSON: the encoded success. A query also sends `Cache-Control: private, no-cache` and an `ETag`, and a repeat request with `If-None-Match` gets 304 with no body.
- 422 `application/problem+json` whose `failure` holds the encoded typed failure.
- 400 `application/problem+json`: the arguments or the cursor do not fit the schema.
- 401 or 403 `application/problem+json`: `access` refused the caller.
- 500 `application/problem+json` with `Internal server error`: a defect. The details stay in the Worker's logs.

Every error answer is an RFC 9457 problem with `type`, `title`, `status`, `instance` and, when the request is traced, `traceId`.

The browser sends a query or a command again, up to 3 more times with a growing wait from 200 ms, when the network fails or the answer is 408, 429, 502, 503 or 504. It stops 10 minutes after the first try. Each command call carries an `Idempotency-Key`, and the Worker answers a repeat of the same key with the first answer instead of running the command again; the same key with other arguments gets a 422 problem. Nothing repeats a 500, because a defect does not go away on its own. Do not add retries inside the query's implementation for the same failures.

A command runs once for each key, whichever isolate or network the repeat comes through. plover marks the key in the D1 database that `website()` adds to the stack as `PLOVER_STATE`, together with who called, and keeps the answer there for an hour. A command keeps running when the browser goes away or its `timeout` passes, for up to 30 seconds, and a repeat waits for its real answer. The caller gets 504 while there is none yet, and also when Cloudflare stopped the Worker in the middle, because plover cannot know how far that run came. When the mark cannot be written, the command does not run and answers 503, which the browser sends again. An answer over 1.5 MB is not kept, and a repeat of its key gets a 500 problem that says so.

A call refused with 401, 403 or 429 runs when it is sent again.

A command answers the queries it invalidates in the same response, so the page refreshes them without a second request. plover does this for every target whose arguments the declaration names: a query that takes no arguments, `Query.entry(args)`, and an optimistic `patch`. A tag or a whole query with arguments is refetched as usual. Nothing in the app changes for it. The browser sends the targets in the `x-plover-refresh` header, and the Worker then answers 200 with `{ value, refreshed }` instead of the plain result. Each refreshed answer is used once, within 10 seconds, and only when no other command finished in between; otherwise the page refetches. A request without the header, such as one from curl, gets the plain answer.

Queries and commands accept only requests whose `Sec-Fetch-Site` is `same-origin` or `none` and, for a command, whose `Origin` is the app's own; another site, a sibling subdomain included, gets 403. Queries and commands are both plain HTTP, so a CDN, a test or curl can call them without a client library.

## The next page's queries run before the click

plover knows which queries each page watches and calls them when the pointer rests on a link, when the link gets focus or is touched, and when the route changes, so the page mounts with its data in the cache. The app declares nothing for it. Each of these calls is the same `GET <base>_api/<key>` as any other, so the ETag still saves the body when nothing changed. A page turns it off with `prefetch: false` in `page()`, and one link with `data-plover-prefetch="off"`.

## Verify

Run `vp check` first and fix everything it reports about the sources. Then run `vp build`, which adds the new service to the generated types, and `vp check` once more. The build must pass and `generated/plover.ts` must list the new service and layer. For a change that touches the call itself, run the app's end-to-end test. It proves that the server code is absent from the browser bundle and that the call works.

For every message the build can print, [errors](references/errors.md) gives the cause and the fix.

## Common mistakes

### HIGH: Waiting inside a request on something the isolate built

The `layer` of `server` is built once per isolate and shared by every request. A request that waits on work another request started through it, such as the flush of an exporter built there, a `Deferred` or a promise kept in that layer, has no I/O of its own left, and workerd cancels it with `The Workers runtime canceled this request because it detected that your Worker's code had hung`. Requests that arrive together all fail this way. Build what a request waits on inside the request, for example with `Layer.build` in the handler or `Effect.provide` around it.

### HIGH: Importing a server file from browser code

Wrong:

```ts no-check
import { ListTodosLive } from "#/todos.server.ts";
```

The build stops with `<file> is a server module and cannot be part of the browser build.` Import the declaration instead, and let the plugin connect the two.

### HIGH: Implementing a service that the server file does not import by name

Wrong:

```ts no-check
import * as Todo from "#/entities/todo/index.ts";

export const Live = Todo.AddTodo.toLayer(build);
```

Correct:

```ts no-check
import { AddTodo } from "#/entities/todo/index.ts";

export const AddTodoLive = AddTodo.toLayer(build);
```

### HIGH: Calling toLayer outside an exported const

Wrong:

```ts no-check
const Live = AddTodo.toLayer(build);
export default Live;
```

The build says how to fix it. Export the layer as `export const AddTodoLive = AddTodo.toLayer(...)`.

### MEDIUM: Putting a secret in the declaration module

The browser bundle contains the declaration module. Put keys and tokens only in `*.server.ts` files and in Worker bindings.

### HIGH: Reading the clock, randomness or the network directly

The build fails on `Date.now()`, `new Date()`, `Math.random()`, `crypto.randomUUID()`, `fetch`, `setTimeout` and `setInterval` in app code, because a seed cannot replay them. Read `Clock.currentTimeMillis` or `DateTime.now`, draw with `Random`, call `HttpClient`, and wait with `Effect.sleep` or a `Schedule`.

### MEDIUM: Adding fetch calls or API routes for the same work

plover already serves every query and command at `<base>_api/<key>`. A second endpoint is a second source of truth for the same types. When something other than the app's own browser must call the Worker, add an HTTP route to the `http` option of `server` instead.

This skill describes [`libs/plover/src/write-modules`](../../../plover/src/write-modules), [`libs/plover-worker/src/serve-worker`](../../../plover-worker/src/serve-worker) and [the sample app](../../../../apps/plover-todo/src).
