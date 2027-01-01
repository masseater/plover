import { Option, Predicate, pipe } from "effect";

import { EXCEPTION_MESSAGE, EXCEPTION_STACKTRACE, EXCEPTION_TYPE } from "#/source-maps/index.ts";

import type { Instrument } from "./instrument.ts";
import { SEVERITY } from "./log-record.ts";
import type { Attributes } from "./log-record.ts";
import { shownText } from "./shown-text.ts";

const textAt = (error: object, key: string): string | undefined =>
  pipe(
    Option.liftPredicate(error, Predicate.hasProperty(key)),
    Option.map((found) => found[key]),
    Option.filter(Predicate.isString),
    Option.getOrUndefined,
  );

const exceptionOf = (error: unknown): Attributes => {
  if (Predicate.hasProperty(error, "message") && Predicate.isString(error.message)) {
    return {
      [EXCEPTION_MESSAGE]: error.message,
      [EXCEPTION_TYPE]: textAt(error, "name"),
      [EXCEPTION_STACKTRACE]: textAt(error, "stack"),
    };
  }
  return { [EXCEPTION_MESSAGE]: shownText(error) };
};

const thrownBy = ({ error, message }: ErrorEvent): Option.Option<unknown> =>
  pipe(
    Option.fromNullishOr<unknown>(error),
    Option.orElse(() => Option.liftPredicate(message, (text) => text !== "")),
  );

/** @internal */
export const errors: Instrument = ({ emit, signal }) => {
  const recorded = (error: Option.Option<unknown>): void => {
    if (Option.isSome(error)) {
      const attributes = exceptionOf(error.value);
      emit({ eventName: "exception", severity: SEVERITY.error, attributes });
    }
  };
  globalThis.addEventListener(
    "error",
    (event) => {
      recorded(thrownBy(event));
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
};
