import { Effect, Fiber, Stream } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { expect, test } from "vite-plus/test";

import { subscribe } from "./subscribe.ts";

/** @hime5 plover.subscribe.test.starting-count */
const STARTING_COUNT = 1;

/** @hime5 plover.subscribe.test.raised-count */
const RAISED_COUNT = 2;

/** @hime5 plover.subscribe.test.final-count */
const FINAL_COUNT = 3;

const heardFrom = <Value>(
  subscription: ReturnType<typeof subscribe<Value, Value>>,
  count: number,
): Effect.Effect<Fiber.Fiber<readonly Value[]>, never, AtomRegistry.AtomRegistry> =>
  subscription.stream.pipe(Stream.take(count), Stream.runCollect, Effect.forkChild);

test("a component hears the current value of an atom first, then every change as a message", () =>
  Effect.gen(function* heard() {
    const count = Atom.make(STARTING_COUNT);
    const registry = yield* AtomRegistry.AtomRegistry;
    const messages = yield* heardFrom(
      subscribe(count, "count", (value) => value),
      FINAL_COUNT,
    );
    yield* Effect.yieldNow;
    registry.set(count, RAISED_COUNT);
    yield* Effect.yieldNow;
    registry.set(count, FINAL_COUNT);
    const received = yield* Fiber.join(messages);

    expect(received).toStrictEqual([STARTING_COUNT, RAISED_COUNT, FINAL_COUNT]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));

test("the key of a subscription is its name, so the runtime starts it once", () => {
  const subscription = subscribe(Atom.make(STARTING_COUNT), "count", (value) => value);

  expect(subscription.key).toBe("count");
});

test("a subscription to one atom does not hear another atom in the same registry", () =>
  Effect.gen(function* separate() {
    const first = Atom.make("a");
    const second = Atom.make("b");
    const registry = yield* AtomRegistry.AtomRegistry;
    const heard = yield* heardFrom(
      subscribe(first, "first", (value) => value),
      RAISED_COUNT,
    );
    yield* Effect.yieldNow;
    registry.set(second, "z");
    registry.set(first, "c");
    const received = yield* Fiber.join(heard);

    expect(received).toStrictEqual(["a", "c"]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));

test("a message is built from each value by the function the component gives", () =>
  Effect.gen(function* mapped() {
    const count = Atom.make(STARTING_COUNT);
    const messages = yield* subscribe(count, "count", (value) => ({
      doubled: value * RAISED_COUNT,
    })).stream.pipe(Stream.take(STARTING_COUNT), Stream.runCollect);

    expect(messages).toStrictEqual([{ doubled: RAISED_COUNT }]);
  }).pipe(Effect.scoped, Effect.provide(AtomRegistry.layer), Effect.runPromise));
