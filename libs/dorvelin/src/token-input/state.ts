import { Array as Arr, Number as Num, Option, Predicate, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";

import { truth } from "#/flag.ts";
import { LOWEST_ALLOWED, ORIGIN, START_INDEX } from "#/numbers.ts";
import { SubmitKey } from "#/submit-key.ts";
import type { AnySubmitKey } from "#/submit-key.ts";

import { Edited } from "./edit-tokens.ts";
import type { TokenTold } from "./edit-tokens.ts";
import { TextSegment } from "./segments.ts";

/**
 * @hime5 dorvelin.token-input.typed-segments
 * @internal
 */
export const Written = Schema.Array(TextSegment);

/**
 * @hime5 dorvelin.token-input.props
 * @stability experimental
 */
export const TokenInputProps = Schema.Struct({
  value: Written,
  label: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  placeholder: Schema.optional(Schema.String),
  submitKey: Schema.optional(SubmitKey),
  history: Written.pipe(Schema.Array, Schema.optional),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  invalid: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
});

/** @internal */
export type Props = typeof TokenInputProps.Type;

/** @internal */
export const submitKeyOf = ({ submitKey = SubmitKey.enums.never }: Props): AnySubmitKey =>
  submitKey;

/** @internal */
export const holdsLines = (props: Props): ReturnType<typeof truth> =>
  truth(submitKeyOf(props) !== SubmitKey.enums.enter);

/**
 * @hime5 dorvelin.token-input.events
 * @stability experimental
 */
export const TokenInputEvents = UiSchema.TaggedEnum({
  Changed: { value: Written },
  Submitted: { value: Written },
});

/** @stability experimental */
export const tokenInputEvents = (): typeof TokenInputEvents => TokenInputEvents;

/**
 * @hime5 dorvelin.token-input.message
 * @internal
 */
export const TokenMessage = UiSchema.TaggedEnum({
  Wrote: { edited: Edited },
  Recalled: { by: Schema.Finite },
  Sent: {},
});

/**
 * @hime5 dorvelin.token-input.model
 * @internal
 */
export const TokenModel = Schema.Struct({
  revision: Schema.Finite,
  back: Schema.Finite,
  draft: Written,
});

type Model = typeof TokenModel.Type;

/**
 * @hime5 dorvelin.token-input.fresh
 * @internal
 */
export const FRESH: Pick<Model, "back" | "draft"> = { back: START_INDEX, draft: [] };

type Step = Component.Update<Model, typeof TokenMessage.Type, typeof TokenInputEvents.Type, Props>;

/** @internal */
export const recalled = (step: Step, by: number): ReturnType<Step["emit"]> => {
  const { history = [], value } = step.props;
  const { back, draft } = step.model;
  const count = Arr.length(history);
  const next = pipe(back + by, Num.clamp({ minimum: LOWEST_ALLOWED, maximum: count }));
  if (next === back) {
    return step.evolve({});
  }
  const kept = [draft, value][Number(back === ORIGIN)] ?? [];
  const shown = pipe(
    Arr.get(history, count - next),
    Option.getOrElse(() => kept),
  );
  return step.evolve({ back: next, draft: kept }).emit(TokenInputEvents.Changed({ value: shown }));
};

/** @internal */
export const heard = (told: TokenTold): typeof TokenMessage.Type => {
  if (Predicate.hasProperty(told, "edited")) {
    return TokenMessage.Wrote({ edited: told.edited });
  }
  if (Predicate.hasProperty(told, "recalled")) {
    return TokenMessage.Recalled({ by: told.recalled });
  }
  return TokenMessage.Sent();
};
