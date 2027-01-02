import { Effect, Layer } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";

/** @hime5 plover-todo.count.count-runtime */
const countRuntime = Atom.runtime(Layer.empty);

/**
 * @hime5 plover-todo.count.initial-count
 * @stability experimental
 */
export const INITIAL_COUNT = 0;

/** @hime5 plover-todo.count.step */
const STEP = 1;

/** @hime5 plover-todo.count.factor */
const FACTOR = 2;

/** @hime5 plover-todo.count.count */
const count = Atom.make(INITIAL_COUNT);

/**
 * @hime5 plover-todo.count.doubled
 * @stability experimental
 */
export const doubled = countRuntime.atom((get) =>
  Effect.sync(() => get(count) * FACTOR).pipe(Effect.withSpan("count/doubled")),
);

/**
 * @hime5 plover-todo.count.bump
 * @stability experimental
 */
export const bump = AtomRegistry.AtomRegistry.use((registry) =>
  Effect.sync(() => {
    registry.update(count, (current) => current + STEP);
  }),
);
