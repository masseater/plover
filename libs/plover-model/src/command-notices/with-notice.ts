import { Cause, Effect, Exit, Option, Predicate, Stream, pipe } from "effect";

import type { LocalizedText } from "#/i18n/index.ts";
import { traceIdOf } from "#/server-failures/index.ts";

import { CommandNotices } from "./command-notices.ts";
import type { CommandOutcome } from "./command-notices.ts";

type FailureNotice<Args, Failure> = [Failure] extends [never]
  ? { readonly failure?: never }
  : { readonly failure: (failure: Failure, args: Args) => LocalizedText };

/** @stability experimental */
export type Notice<Args, Done, Failure> = FailureNotice<Args, Failure> & {
  readonly success: "none" | ((args: Args, done: Done) => LocalizedText);
};

/** @stability experimental */
export type StreamNotice<Args, Failure> = FailureNotice<Args, Failure> & {
  readonly success: "none" | ((args: Args) => LocalizedText);
};

/** @hime5 plover.command-notices.written */
interface Written {
  readonly success: "none" | ((args: unknown, done: unknown) => LocalizedText);
  readonly failure?: ((failure: unknown, args: unknown) => LocalizedText) | undefined;
}

/** @hime5 plover.command-notices.run */
type Run = (args: unknown) => unknown;

const succeeded = (
  { success }: Written,
  args: unknown,
  done: unknown,
): Option.Option<LocalizedText> => {
  if (success === "none") {
    return Option.none();
  }
  return Option.some(success(args, done));
};

const failed = (
  notice: Written,
  args: unknown,
  cause: Cause.Cause<unknown>,
): Option.Option<LocalizedText> =>
  pipe(
    Option.fromUndefinedOr(notice.failure),
    Option.zipWith(Cause.findErrorOption(cause), (written, failure) => written(failure, args)),
  );

const tell = (outcome: CommandOutcome): Effect.Effect<void> =>
  Effect.serviceOption(CommandNotices).pipe(
    Effect.flatMap(
      Option.match({ onNone: () => Effect.void, onSome: (notices) => notices.tell(outcome) }),
    ),
  );

const traceOf = (cause: Cause.Cause<unknown>): Effect.Effect<Option.Option<string>> =>
  Effect.currentSpan.pipe(
    Effect.map(({ traceId }) => traceId),
    Effect.option,
    Effect.map((current) =>
      cause.pipe(
        traceIdOf,
        Option.orElse(() => current),
      ),
    ),
  );

const told =
  (key: string, notice: Written, args: unknown) =>
  <Failure>(exit: Exit.Exit<unknown, Failure>): Effect.Effect<void> =>
    Exit.match(exit, {
      onSuccess: (done) => tell({ _tag: "Succeeded", key, text: succeeded(notice, args, done) }),
      onFailure: (cause) => {
        if (Cause.hasInterruptsOnly(cause)) {
          return Effect.void;
        }
        return traceOf(cause).pipe(
          Effect.flatMap((traceId) =>
            tell({ _tag: "Failed", key, text: failed(notice, args, cause), traceId }),
          ),
        );
      },
    });

const stayed = <Failure>(cause: Cause.Cause<Failure>): Effect.Effect<never, Failure> =>
  Effect.serviceOption(CommandNotices).pipe(
    Effect.flatMap(
      Option.match({
        onNone: () => Effect.failCause(cause),
        onSome: () =>
          Effect.logError("A command failed", cause).pipe(Effect.andThen(Effect.interrupt)),
      }),
    ),
  );

const isEffect: Predicate.Refinement<unknown, Effect.Effect<unknown>> = (
  value,
): value is Effect.Effect<unknown> => Effect.isEffect(value);

const isStream: Predicate.Refinement<unknown, Stream.Stream<unknown>> = (
  value,
): value is Stream.Stream<unknown> => Stream.isStream(value);

const isRun: Predicate.Refinement<unknown, Run> = (value): value is Run =>
  Predicate.isFunction(value);

const noticing =
  (key: string, notice: Written) =>
  (run: unknown): unknown => {
    if (!isRun(run)) {
      return run;
    }
    return (args: unknown): unknown => {
      const running = run(args);
      const ended = told(key, notice, args);
      if (isEffect(running)) {
        return running.pipe(Effect.onExit(ended), Effect.catchCauseIf(Cause.hasDies, stayed));
      }
      if (isStream(running)) {
        return running.pipe(
          Stream.onExit(ended),
          Stream.catchCauseIf(Cause.hasDies, (cause) => cause.pipe(stayed, Stream.fromEffect)),
        );
      }
      return running;
    };
  };

/** @hime5 plover.command-notices.layered */
interface Layered {
  toLayer: (build: unknown) => unknown;
}

const isLayered: Predicate.Refinement<unknown, Layered> = (service): service is Layered =>
  Predicate.hasProperty(service, "toLayer") && Predicate.isFunction(service.toLayer);

/** @internal */
export const withNotice = (key: string, service: unknown, notice: Written): unknown => {
  if (!isLayered(service)) {
    return service;
  }
  const { toLayer } = service;
  const noticed = noticing(key, notice);
  service.toLayer = (build): unknown => {
    if (isEffect(build)) {
      return toLayer(build.pipe(Effect.map(noticed)));
    }
    return toLayer(noticed(build));
  };
  return service;
};
