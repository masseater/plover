import { Effect, Option, Predicate, pipe } from "effect";

import { SEVERITY } from "#/browser-telemetry/log-record.ts";
import { EXCEPTION_MESSAGE, EXCEPTION_STACKTRACE, EXCEPTION_TYPE } from "#/source-maps/index.ts";

import type { Instrument } from "./instrument.ts";
import { shownText } from "./shown-text.ts";

const textAt = (error: object, key: string): Option.Option<string> =>
  pipe(
    Option.liftPredicate(error, Predicate.hasProperty(key)),
    Option.map((found) => found[key]),
    Option.filter(Predicate.isString),
  );

const exceptionOf = (error: unknown): Readonly<Record<string, string | undefined>> => {
  if (Predicate.hasProperty(error, "message") && Predicate.isString(error.message)) {
    return {
      [EXCEPTION_MESSAGE]: error.message,
      [EXCEPTION_TYPE]: Option.getOrUndefined(textAt(error, "name")),
      [EXCEPTION_STACKTRACE]: Option.getOrUndefined(textAt(error, "stack")),
    };
  }
  return { [EXCEPTION_MESSAGE]: shownText(error) };
};

/** @internal */
export const errors: Instrument = ({ emit, signal }) => {
  const recorded = (error: Option.Option<unknown>): void => {
    if (Option.isSome(error)) {
      const attributes = exceptionOf(error.value);
      emit({ eventName: "exception", severity: SEVERITY.error, attributes });
    }
  };
  return Effect.sync(() => {
    globalThis.addEventListener(
      "error",
      ({ error, message }: ErrorEvent) => {
        recorded(
          pipe(
            Option.fromNullishOr<unknown>(error),
            Option.orElse(() => Option.liftPredicate(message, (text) => text !== "")),
          ),
        );
      },
      { signal },
    );
    globalThis.addEventListener(
      "unhandledrejection",
      (event: PromiseRejectionEvent) => {
        recorded(Option.fromNullishOr<unknown>(event.reason));
      },
      { signal },
    );
  });
};
