import { DateTime, Option, Predicate, Result, Schema, pipe } from "effect";
import type { DateFieldProps } from "effect/ui/kit";

import type { AgentFace } from "#/describe-part/index.ts";

/**
 * @hime5 dorvelin.describe-choices.form-fields
 * @internal
 */
export const FormFields = {
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
  name: Schema.optional(Schema.String),
  form: Schema.optional(Schema.String),
};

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

/**
 * @hime5 dorvelin.describe-choices.day-text
 * @internal
 */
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

/** @internal */
export type Locks = Pick<DateFieldProps, "disabled" | "readOnly" | "required">;

/** @internal */
export const isLocked = ({ disabled = false, readOnly = false }: Locks): boolean =>
  disabled || readOnly;

/** @internal */
export const locksOf = ({ disabled, readOnly, required }: Locks): AgentFace => ({
  disabled,
  readOnly,
  required,
});

/**
 * @hime5 dorvelin.describe-choices.picker
 * @internal
 */
export interface Picker extends Locks, Pick<AgentFace, "value" | "open" | "busy"> {
  readonly items: AgentFace["options"];
}

/** @internal */
export const faceOfPicker = (props: Picker): AgentFace => ({
  ...locksOf(props),
  value: props.value,
  options: props.items,
  open: props.open,
  busy: props.busy,
});
