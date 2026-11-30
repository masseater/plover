---
name: write-server-code
description: >
  Use when adding or changing a query or command in a @masseater.dev/plover app: declaring it in a
  module the browser can import, implementing it with toLayer in a *.server.ts file, giving the
  Worker the services the implementation needs through the layer of server, reading Cloudflare
  bindings, returning typed errors, and choosing between a plain, a streaming and a no-result
  call. A new app is created first.
metadata:
  purpose: >
    Let an AI put server logic beside the screen that uses it, keep it out of the browser bundle,
    and call it from the browser with types, without writing an endpoint or a fetch call.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
sources:
  - "masseater/masseater.dev:libs/plover/src/features/split-build/**"
  - "masseater/masseater.dev:libs/plover/src/features/serve-worker/**"
  - "masseater/masseater.dev:libs/plover/src/shared/lib/remote.ts"
  - "masseater/masseater.dev:apps/plover-todo/src/**"
---

# write-server-code

A query reads data and a command changes it. Both are Effect UI services. The browser and the Worker share the declaration, and only the Worker holds the implementation.

Split the work into two files.

| File                             | Holds                                                | Seen by            |
| -------------------------------- | ---------------------------------------------------- | ------------------ |
| A module such as `list-todos.ts` | The `Query.Service` or `Command.Service` declaration | Browser and Worker |
| A file ending in `.server.ts`    | The `toLayer` call that implements it                | Worker only        |

## Declare it

```ts no-check
import { Query } from "@effect/ui";
import { Schema } from "effect";

export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  success: Schema.Array(Schema.String),
  staleTime: 0,
}) {}
```

A command takes `args` and may list the queries it invalidates.

```ts no-check
import { Command } from "@effect/ui";
import { Schema } from "effect";

export class AddTodo extends Command.Service<AddTodo>()("todo/AddTodo", {
  args: { title: Schema.String },
  success: TodoMessage,
  invalidates: () => [ListTodos],
}) {}
```

The key, such as `"todo/AddTodo"`, is the name of the RPC call and of the span. Keep it unique in the app.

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

You write no registration. The plugin writes `src/app/generated/plover.ts` and the Worker uses it.

## Give the Worker what the implementation needs

`toLayer(Effect.gen(...))` may require other services, such as `TodoStore`. Provide them in the `layer` that `server` takes.

```ts no-check
export const worker = server({
  pages: { root: TodosPage, routes: TodoRoute },
  layer: TodoStore.layer,
});
```

The type of `layer` is computed from the generated registry. If an implementation requires a service that `layer` does not provide, `server` stops type-checking. Fix the layer. Do not cast it.

## Read Cloudflare bindings

Import `env` from `cloudflare:workers` inside the server file. plover adds no binding layer.

```ts no-check
import { env } from "cloudflare:workers";

export const ListTodosLive = ListTodos.toLayer(
  Effect.gen(function* build() {
    return () => Effect.promise(() => env.DB.prepare("select title from todo").all());
  }),
);
```

Declare the binding in the app's Alchemy stack, in the deploy use case of a new app. Check the cost of any new binding with `cloudflare-caution` before you use it.

## Return a typed error

Declare the error schema on the service. The failure of the implementation then reaches the browser as the same typed value.

```ts no-check
export class TitleTaken extends Schema.TaggedError<TitleTaken>()("TitleTaken", {
  title: Schema.String,
}) {}

export class AddTodo extends Command.Service<AddTodo>()("todo/AddTodo", {
  args: { title: Schema.String },
  success: TodoMessage,
  error: TitleTaken,
}) {}
```

Fail with it in the implementation as with any Effect failure. Anything the implementation throws or dies with that is not in the declared error is logged on the Worker, and the browser only receives `Internal server error`. Do not put secrets or stack traces in a typed error, because it crosses the network.

## Pick the call shape

The shape follows the declaration. You do not choose it anywhere else.

- A query or a command that returns one value: the implementation returns an `Effect`.
- `Query.StreamService`, or a command with `stream: true`: the implementation returns a `Stream`, and the browser receives each element as it is produced.
- A command whose success schema is a no-op: one request, no result.

An infinite query has no RPC form yet. Declaring one stops the app at start with `UnsupportedService`. Use a plain query with a page argument until that is supported.

## Verify

Run `vp build`, then `vp check`. The build must pass and `generated/plover.ts` must list the new service and layer. For a change that touches the call itself, run the app's end-to-end test. It proves that the server code is absent from the browser bundle and that the call works.

For every message the build can print, [errors](references/errors.md) gives the cause and the fix.

## Common mistakes

### HIGH: Importing a server file from browser code

Wrong:

```ts no-check
import { ListTodosLive } from "#/app/todos.server.ts";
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

### MEDIUM: Adding fetch calls or API routes for the same work

Effect RPC at `<base>_rpc` already carries every call. A second endpoint is a second source of truth for the same types.
