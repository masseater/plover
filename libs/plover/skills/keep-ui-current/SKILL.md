---
name: keep-ui-current
description: >
  Not implemented yet. Use when data shown in a plover app must stay current in every open
  browser, across tabs, users and background work, without writing realtime or state-sync code:
  reactivityKeys on queries, invalidates and optimistic on commands, and Reactivity.mutation in
  server code.
metadata:
  purpose: >
    Let an AI write queries and commands with keys so that every screen that shows the data stays
    current, with no realtime code.
  type: core
  library: "@masseater.dev/plover"
  library_version: "0.0.0"
requires:
  - write-server-code
---

# keep-ui-current

> Not implemented yet. This page is the target interface that the owner agreed on. The code below is the shape an app will write once plover supports it. Do not use it in an app until this note is gone.

There is no realtime API and no client store to sync by hand. Server state reaches the UI only through queries, and a query stays current in every open browser by itself. Effect UI already gives the issuing browser `invalidates`, `optimistic` and `writes` on commands and `reactivityKeys` on queries, all on `effect/reactivity`. plover stretches that same `Reactivity` across the network.

## Name the keys

A query names the keys of the data it reads.

```ts no-check
export class ListTodos extends Query.Service<ListTodos>()("todo/ListTodos", {
  args: { listId: Schema.String },
  success: Schema.Array(Todo),
  reactivityKeys: ({ listId }) => ({ todos: [listId] }),
}) {}
```

A command names what it changes, and may patch the screen before the server answers.

```ts no-check
export class AddTodo extends Command.Service<AddTodo>()("todo/AddTodo", {
  args: { listId: Schema.String, title: Schema.String },
  success: Todo,
  invalidates: ({ listId }) => [ListTodos.target({ listId })],
  optimistic: ({ listId, title }) => [
    ListTodos.patch({ listId }, (todos) => [...todos, Todo.draft({ title })]),
  ],
}) {}
```

A job, a cron, a workflow or an endpoint that changes data says so in one line.

```ts no-check
yield * Reactivity.mutation({ todos: [listId] })(insertTodo);
```

## What plover does with no app code

- The server renders every query on the page and hands the results to the browser, so hydration fetches nothing.
- A command that succeeds on the server, and every `Reactivity.mutation` anywhere on the server, publishes its keys to the app's Durable Object. Every open browser holds one hibernatable WebSocket to it and invalidates the matching queries, which refetch over RPC.
- Another tab, another user and a background job all update the screen the same way.
- Atoms that read queries share the same `Reactivity`, so UI state derived from server state updates with it.
- The socket reconnects by itself and invalidates everything that it may have missed.

## The promise

An AI that has this skill writes queries and commands with keys, and every screen that shows the data stays current, across tabs, users and background work.
