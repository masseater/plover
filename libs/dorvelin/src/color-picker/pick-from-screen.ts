import { Effect, Option, Predicate, Schema, pipe } from "effect";

import { behavior } from "#/behaviors/index.ts";

/** @hime5 dorvelin.color-picker.eye-dropper */
interface EyeDropper {
  readonly open: (options: {
    readonly signal: AbortSignal;
  }) => Promise<{ readonly sRGBHex: string }>;
}

/** @hime5 dorvelin.color-picker.eye-dropper-maker */
type EyeDropperMaker = new () => EyeDropper;

const isMaker: Predicate.Refinement<unknown, EyeDropperMaker> = (given): given is EyeDropperMaker =>
  Predicate.isFunction(given);

const maker = (): Option.Option<EyeDropperMaker> =>
  pipe(
    Option.liftPredicate(globalThis, Predicate.hasProperty("EyeDropper")),
    Option.map(({ EyeDropper }) => EyeDropper),
    Option.filter(isMaker),
  );

/**
 * @internal
 */
export const PickFromScreen = behavior<string>()(
  "DorvelinPickFromScreen",
  { disabled: Schema.Boolean },
  ({ node, signal, latest, tell }) =>
    Effect.sync(() => {
      node.hidden = Option.isNone(maker());
      node.addEventListener(
        "click",
        () => {
          const picked = pipe(
            Effect.fromOption(maker()),
            Effect.filterOrFail(() => !latest().disabled),
            Effect.flatMap((Maker) =>
              Effect.tryPromise({
                try: () => new Maker().open({ signal }),
                catch: () => "closed" as const,
              }),
            ),
            Effect.tap(({ sRGBHex }) =>
              Effect.sync(() => {
                tell(sRGBHex);
              }),
            ),
            Effect.ignore,
          );
          Effect.runFork(picked, { signal });
        },
        { signal },
      );
    }),
);
