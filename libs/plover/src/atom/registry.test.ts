import { Deferred, Effect, Layer } from "effect";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";
import { expect, test } from "vite-plus/test";

import { registryLayer } from "./registry.ts";

/** @hime5 plover.registry.test.key */
const KEY = "todos";

/** @hime5 plover.registry.test.reactivity-of-runtime */
const reactivityOfRuntime = Atom.runtime(Layer.empty).atom(Effect.service(Reactivity.Reactivity));

test("an atom runtime and the host that mounts the app read the same Reactivity", () =>
  Effect.gen(function* shared() {
    const registry = yield* AtomRegistry.AtomRegistry;
    const host = yield* Reactivity.Reactivity;
    const fromAtom = yield* AtomRegistry.getResult(registry, reactivityOfRuntime);

    expect(fromAtom).toBe(host);
  }).pipe(Effect.scoped, Effect.provide(registryLayer), Effect.runPromise));

/** @hime5 plover.registry.test.mutates */
const mutates = Atom.runtime(Layer.empty).fn((request: string) => Effect.succeed(request), {
  reactivityKeys: [KEY],
});

test("a write through an atom invalidates the keys that the host's queries registered", () =>
  Effect.gen(function* invalidates() {
    const registry = yield* AtomRegistry.AtomRegistry;
    const reactivity = yield* Reactivity.Reactivity;
    const invalidated = yield* Deferred.make<string>();
    yield* Effect.acquireRelease(
      Effect.sync(() =>
        reactivity.registerUnsafe([KEY], () => {
          Deferred.doneUnsafe(invalidated, Effect.succeed(KEY));
        }),
      ),
      (cancel) => Effect.sync(cancel),
    );
    registry.mount(mutates);
    registry.set(mutates, "go");
    const key = yield* Deferred.await(invalidated);

    expect(key).toBe(KEY);
  }).pipe(Effect.scoped, Effect.provide(registryLayer), Effect.runPromise));
