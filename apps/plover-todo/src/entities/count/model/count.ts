import { Effect, Layer } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

const countRuntime = Atom.runtime(Layer.empty);

/** @stability experimental */
export const INITIAL_COUNT = 0;

const STEP = 1;

const FACTOR = 2;

const count = Atom.make(INITIAL_COUNT);

/** @stability experimental */
export const doubled = countRuntime.atom((get) =>
  Effect.sync(() => get(count) * FACTOR).pipe(Effect.withSpan("count/doubled")),
);

/** @stability experimental */
export const bump = AtomRegistry.AtomRegistry.use((registry) =>
  Effect.sync(() => {
    registry.update(count, (current) => current + STEP);
  }),
);
