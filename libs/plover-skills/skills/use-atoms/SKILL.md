---
name: use-atoms
description: >
  Use when a plover app needs browser state that components read and commands write, state derived
  from query results, or an atom that runs an effect: atoms from effect/reactivity, subscribe from
  @r_masseater/plover/atom, and the AtomRegistry and Reactivity that plover already provides.
---

# use-atoms

This skill exists to let an AI add atoms to a plover app with no registry, no Reactivity layer and no tracer, and keep atoms and Effect UI queries on one Reactivity.

effect-atom lives in `effect/reactivity` (`Atom`, `AtomRegistry`, `Reactivity`). `@effect/atom-react` is for React, so a plover app does not use it.

plover provides one `AtomRegistry` and one `Reactivity` in the browser and in the Worker. An app provides nothing.

## 前提

- <skill:@r_masseater/plover-skills#write-server-code>

## Read an atom in a component

Return `subscribe(atom, "name", toMessage)` from `@r_masseater/plover/atom` in `subscriptions`. It sends the current value first and every change after it as a message. A subscription never runs on the server, so atoms hold browser state.

## Write an atom in a command

`AtomRegistry` and `Reactivity` are framework services inside a `Command.make` body, so `yield* AtomRegistry.AtomRegistry` needs no layer.

## One Reactivity

The `Reactivity` is the one Effect UI's query cache reads and the one every `Atom.runtime` and `Atom.withReactivity` uses. `reactivityKeys` on a query, `Reactivity.invalidate` in a command and `reactivityKeys` on an `Atom.fn` all meet in it, so a write that invalidates a key refetches the queries that name it.

## Atoms that run effects

Build them with `Atom.runtime(layer)`. plover adds the browser's tracer to every atom runtime, so `Effect.withSpan` inside an atom lands in the page's trace.

## Common mistakes

- Providing `AtomRegistry` or `Reactivity` in the app, or using `@effect/atom-react`. plover already provides one registry and one `Reactivity`, and a second one splits the invalidations.
- Adding a tracer to an atom runtime. plover already registers one.
- Reading an atom on the server. A subscription does not run there.

This skill describes [`libs/plover-model/src/atom`](../../../plover-model/src/atom), [`libs/plover-model/src/atom.ts`](../../../plover/src/atom.ts) and [`apps/plover-todo/src/count`](https://github.com/masseater/masseater.dev/tree/74a5ed875108405b010fa2ba365c75d3d11cba91/apps/plover-todo/src/count).
