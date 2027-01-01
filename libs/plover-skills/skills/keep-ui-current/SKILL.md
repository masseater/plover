---
name: keep-ui-current
description: >
  Use when data shown in a plover app must stay current after a change: invalidates and optimistic
  on commands, Query.Tag for groups of queries, reactivityKeys for changes outside a command, how a
  write reaches the screens of the same browser, and how to reach other open browsers with staleTime
  or a push channel.
---

# keep-ui-current

This skill exists to let an AI declare what commands change so that every screen of a browser that shows the data stays current, and choose a way to reach other browsers.

There is no client store to sync by hand. Server state reaches the UI only through queries, and a command names the queries that refetch after it with `invalidates`. Every plover command declares `invalidates`, so a command that forgets the queries it changes fails the type check; `() => []` says it changes none.

## 前提

- <skill:@r_masseater/plover-skills#write-server-code>

## Name what a command changes

A query declares the data it reads.

```ts no-check
export class ListTodos extends queryService<ListTodos>()({
  access: ownerAccess(),
  args: { listId: Schema.String },
  success: Schema.Array(Todo),
  maxItems: 200,
}) {}
```

A command names the queries it changes, and may patch the screen before the server answers.

```ts no-check
export class AddTodo extends commandService<AddTodo>()({
  access: ownerAccess(),
  impact: "reversible",
  args: { listId: lineSchema({ max: 40 }), title: lineSchema({ max: 120 }) },
  success: Todo,
  invalidates: ({ listId }) => [ListTodos.entry({ listId })],
  optimistic: ({ listId, title }) => [
    ListTodos.patch({ listId }, (todos) => [...todos, Todo.draft({ title })]),
  ],
  notice: { success: () => messages.text("added") },
}) {}
```

`optimistic` is required. Write `false` for a command whose result the browser cannot know, such as one that runs a model. When the command fails, the patch is rolled back and the failure is told with its trace id.

`invalidates` takes three kinds of target.

| Target                        | Refetches                                                            |
| ----------------------------- | -------------------------------------------------------------------- |
| `ListTodos.entry({ listId })` | The query with these arguments                                       |
| `ListTodos`                   | The query with every argument it was called with                     |
| `Query.Tag("todos")`          | Every query that lists the tag in `tags`, without naming the queries |

`invalidates` does not read `reactivityKeys`. Give a query `reactivityKeys` when something other than a command changes its data, such as a message that arrives over a WebSocket, and call `Reactivity.invalidate` with the same keys there. A query that needs both takes both.

## What stays current

- The browser that ran the command refetches every query that its `invalidates` names.
- Atoms that read queries share the same `Reactivity`, so state derived from server state updates with it.
- The server renders every query on the page and hands the results to the browser, so hydration fetches nothing.

## Other open browsers

All of this keeps one browser current. A change made in another tab, by another user or by a background job reaches this browser only when it refetches. Choose one of two ways.

- Give the query a short `staleTime`, so it refetches when the page regains focus or navigates.
- Push the change. Accept hibernatable WebSockets in a Durable Object of the same stack, as the Alchemy guide shows, broadcast the keys that changed, and call `Reactivity.invalidate` with them in the browser. Every query whose `reactivityKeys` name one of them refetches.

Poll or push only where staleness matters, because every open socket and every refetch is usage.

## Common mistakes

### HIGH: Expecting a write in one browser to update another

`invalidates` and `Reactivity.invalidate` act inside one browser runtime. Use `staleTime` or a push channel.

### HIGH: Expecting a command to reach a query through its keys

A command whose `invalidates` leaves a query out does not refetch it, whatever its `reactivityKeys` say. Name the query, its `entry` or its tag.

### MEDIUM: Naming keys that do not match

`Reactivity.invalidate` reaches only the queries that name the same keys. Build both from one constant.
