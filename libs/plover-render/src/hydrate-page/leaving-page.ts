import { Effect, Layer, Option, pipe } from "effect";

const skippable = (transition: ViewTransition): Effect.Effect<void> =>
  Effect.promise(() => transition.ready).pipe(Effect.ignoreCause);

/**
 * @hime5 plover.leaving-page.leaving-page
 * @internal
 */
export const leavingPage: Layer.Layer<never> = Layer.effectDiscard(
  Effect.sync(() => {
    globalThis.addEventListener("pageswap", ({ viewTransition }) => {
      pipe(
        Option.fromNullishOr(viewTransition),
        Option.map(skippable),
        Option.getOrElse(() => Effect.void),
        Effect.runFork,
      );
    });
  }),
);
