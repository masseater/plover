import { DateTime, Option, Predicate, Result, Schema, pipe } from "effect";

import type { AgentFace } from "#/describe-part/index.ts";

/** @internal */
export const dayText = (value: DateTime.DateTime | null | undefined): string | null =>
  pipe(
    Option.fromNullishOr(value),
    Option.map((date) => DateTime.formatIsoDate(date)),
    Option.getOrNull,
  );

/** @internal */
export const dayOf = (text: string): Result.Result<DateTime.Utc, string> =>
  pipe(
    DateTime.make(text),
    Option.map((date) => DateTime.startOf(date, "day")),
    Option.map(DateTime.toUtc),
    Result.fromOption(() => `${text} is not a date such as 2026-01-31`),
  );

/** @internal */
export const DayText = Schema.String.annotate({ description: "A date such as 2026-01-31." });

/** @internal */
export const dayOrNull = <Event>(
  value: string | null,
  made: (date: DateTime.Utc | null) => Event,
): Result.Result<Event, string> => {
  if (Predicate.isNull(value)) {
    return Result.succeed(made(value));
  }
  return pipe(dayOf(value), Result.map(made));
};

/** @hime5 dorvelin.describe-choices.locks */
interface Locks {
  readonly disabled?: boolean | undefined;
  readonly readOnly?: boolean | undefined;
  readonly required?: boolean | undefined;
}

/** @internal */
export const locksOf = ({ disabled, readOnly, required }: Locks): AgentFace => ({
  disabled,
  readOnly,
  required,
});
