import { Effect, Layer } from "effect";
import { Atom } from "effect/reactivity";
import { Tracer } from "effect/Tracer";

import type { Signals } from "./signals.ts";

/** @internal */
export const tracing = ({ tracer }: Signals): Layer.Layer<never> => {
  const traced = Layer.succeed(Tracer)(tracer);
  const atoms = Layer.effectDiscard(
    Effect.sync(() => {
      Atom.runtime.addGlobalLayer(traced);
    }),
  );
  return Layer.mergeAll(traced, atoms);
};
