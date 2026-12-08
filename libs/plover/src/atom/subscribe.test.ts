import { Effect, Fiber, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, test } from "vite-plus/test";

import { subscribe } from "./subscribe.ts";

/** @hime5 plover.subscribe.test.first */
const FIRST = 1;

/** @hime5 plover.subscribe.test.second */
const SECOND = 2;

/** @hime5 plover.subscribe.test.third */
const THIRD = 3;

const heardFrom = <Value>(
  subscription: ReturnType<typeof subscribe<Value, Value>>,
  count: number,
): Effect.Effect<Fiber.Fiber<readonly Value[]>, never, AtomRegistry.AtomRegistry> =>
  subscription.stream.pipe(Stream.take(count), Stream.runCollect, Effect.forkChild);

test("a component hears the current value of an atom first, then every change as a message", () =>
  Effect.gen(function* heard() {
    const count = Atom.make(FIRST);
    const registry = yield* AtomRegistry.AtomRegistry;
    const messages = yield* heardFrom(
      subscribe(count, "count", (value) => value),
      THIRD,
    );
    yield* Effect.yieldNow;
    registry.set(count, SECOND);
    yield* Effect.yieldNow;
    registry.set(count, THIRD);
    const received = yield* Fiber.join(messages);

    expect(received).toStrictEqual([FIRST, SECOND, THIRD]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));

test("the key of a subscription is its name, so the runtime starts it once", () => {
  const subscription = subscribe(Atom.make(FIRST), "count", (value) => value);

  expect(subscription.key).toBe("count");
});

test("a subscription to one atom does not hear another atom in the same registry", () =>
  Effect.gen(function* separate() {
    const first = Atom.make("a");
    const second = Atom.make("b");
    const registry = yield* AtomRegistry.AtomRegistry;
    const heard = yield* heardFrom(
      subscribe(first, "first", (value) => value),
      SECOND,
    );
    yield* Effect.yieldNow;
    registry.set(second, "z");
    registry.set(first, "c");
    const received = yield* Fiber.join(heard);

    expect(received).toStrictEqual(["a", "c"]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));

test("a message is built from each value by the function the component gives", () =>
  Effect.gen(function* mapped() {
    const count = Atom.make(FIRST);
    const messages = yield* subscribe(count, "count", (value) => ({
      doubled: value * SECOND,
    })).stream.pipe(Stream.take(FIRST), Stream.runCollect);

    expect(messages).toStrictEqual([{ doubled: SECOND }]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));
