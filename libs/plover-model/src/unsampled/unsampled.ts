import { Context, Effect, Option, References } from "effect";

/**
 * @hime5 plover.unsampled.unsampled-loggers
 * @internal
 */
export const UnsampledLoggers = Context.Reference<
  Option.Option<typeof References.CurrentLoggers.Service>
>("plover/UnsampledLoggers", { defaultValue: () => Option.none() });

/** @internal */
export const unsampled = (log: Effect.Effect<void>): Effect.Effect<void> =>
  UnsampledLoggers.pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => log,
        onSome: (loggers) => log.pipe(Effect.provideService(References.CurrentLoggers, loggers)),
      }),
    ),
  );
