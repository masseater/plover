import {
  Array as Arr,
  Cause,
  Context,
  Effect,
  Match,
  Option,
  Predicate,
  Stream,
  pipe,
} from "effect";
import type { Tracer } from "effect";

/** @internal */
export class FailedTrace extends Context.Service<FailedTrace, string>()(
  "@r_masseater/plover-model/server-failures/failed-trace/FailedTrace",
) {}

/** @hime5 plover.server-failures.failed-trace.traced-values */
const tracedValues = new WeakMap<object, string>();

const objectOf = <Failure>(reason: Cause.Reason<Failure>): Option.Option<object> =>
  Match.value(reason).pipe(
    Match.tag("Fail", ({ error }): Option.Option<unknown> => Option.some(error)),
    Match.tag("Die", ({ defect }): Option.Option<unknown> => Option.some(defect)),
    Match.orElse(() => Option.none()),
    Option.filter(Predicate.isObject),
  );

const remembered = <Failure>(
  cause: Cause.Cause<Failure>,
  traceId: string,
): Cause.Cause<Failure> => {
  for (const value of pipe(cause.reasons, Arr.map(objectOf), Arr.getSomes)) {
    tracedValues.set(value, traceId);
  }
  return cause.pipe(Cause.annotate(Context.make(FailedTrace, traceId)));
};

const withTrace =
  <Failure>(cause: Cause.Cause<Failure>) =>
  (span: Option.Option<Tracer.Span>): Cause.Cause<Failure> =>
    Option.match(span, {
      onNone: () => cause,
      onSome: ({ traceId }) => remembered(cause, traceId),
    });

const annotated = <Failure>(cause: Cause.Cause<Failure>): Effect.Effect<never, Failure> =>
  Effect.currentSpan.pipe(
    Effect.option,
    Effect.map(withTrace(cause)),
    Effect.flatMap(Effect.failCause),
  );

/** @internal */
export const tracedFailure = <Value, Failure, Requirements>(
  effect: Effect.Effect<Value, Failure, Requirements>,
): Effect.Effect<Value, Failure, Requirements> => effect.pipe(Effect.catchCause(annotated));

/** @internal */
export const tracedStreamFailure = <Value, Failure, Requirements>(
  stream: Stream.Stream<Value, Failure, Requirements>,
): Stream.Stream<Value, Failure, Requirements> =>
  stream.pipe(Stream.catchCause((cause) => annotated(cause).pipe(Stream.fromEffect)));

/** @internal */
export const traceIdOf = <Failure>(cause: Cause.Cause<Failure>): Option.Option<string> =>
  cause.pipe(
    Cause.annotations,
    Context.getOption(FailedTrace),
    Option.orElse(() =>
      Arr.findFirst(cause.reasons, (reason) =>
        Option.flatMap(objectOf(reason), (value) =>
          Option.fromUndefinedOr(tracedValues.get(value)),
        ),
      ),
    ),
  );
