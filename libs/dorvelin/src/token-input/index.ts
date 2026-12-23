import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { Mount, UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import { Html } from "effect/ui/html";

import { locksOf } from "#/describe-choices/index.ts";
import { describePart, does, sets } from "#/describe-part/index.ts";
import { flag, said, truth } from "#/flag.ts";
import { ZERO } from "#/numbers.ts";
import { ownStyle } from "#/own-style.ts";

import { EditTokens, Edited } from "./edit-tokens.ts";
import type { TokenTold } from "./edit-tokens.ts";
import { TextSegment, plainText, tidied } from "./segments.ts";
import type { Segment } from "./segments.ts";

export {
  plainText,
  textPut,
  tokenPut,
  wordsPut,
  inputTokenSchema,
  textSegmentSchema,
} from "./segments.ts";

/** @hime5 dorvelin.token-input.value */
const Written = Schema.Array(TextSegment);

/**
 * @hime5 dorvelin.token-input.props
 * @stability experimental
 */
export const TokenInputProps = Schema.Struct({
  value: Written,
  label: Schema.optional(Schema.String),
  name: Schema.optional(Schema.String),
  placeholder: Schema.optional(Schema.String),
  submitOn: pipe(Schema.Literals(["enter", "mod-enter", "never"]), Schema.optional),
  history: Written.pipe(Schema.Array, Schema.optional),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  invalid: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
});

type Props = typeof TokenInputProps.Type;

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

/** @hime5 dorvelin.token-input.message */
const TokenMessage = UiSchema.TaggedEnum({
  Wrote: { edited: Edited },
  Recalled: { by: Schema.Finite },
  Sent: {},
});

/** @hime5 dorvelin.token-input.model */
const TokenModel = Schema.Struct({
  revision: Schema.Finite,
  back: Schema.Finite,
  draft: Written,
});

type Model = typeof TokenModel.Type;

type Step = Component.Update<Model, typeof TokenMessage.Type, typeof TokenInputEvents.Type, Props>;

const recalled = (step: Step, by: number): ReturnType<Step["emit"]> => {
  const { history = [], value } = step.props;
  const { back, draft } = step.model;
  const count = Arr.length(history);
  const next = pipe(back + by, Num.clamp({ minimum: ZERO, maximum: count }));
  if (next === back) {
    return step.evolve({});
  }
  const kept = [draft, value][Number(back === ZERO)] ?? [];
  const shown = pipe(
    Arr.get(history, count - next),
    Option.getOrElse(() => kept),
  );
  return step.evolve({ back: next, draft: kept }).emit(TokenInputEvents.Changed({ value: shown }));
};

const heard = (told: TokenTold): typeof TokenMessage.Type => {
  if (Predicate.hasProperty(told, "edited")) {
    return TokenMessage.Wrote({ edited: told.edited });
  }
  if (Predicate.hasProperty(told, "recalled")) {
    return TokenMessage.Recalled({ by: told.recalled });
  }
  return TokenMessage.Sent();
};

/** @hime5 dorvelin.token-input.headless */
const Headless = Html.component({
  name: "TokenInput",
  props: TokenInputProps,
  model: TokenModel,
  message: TokenMessage,
  events: TokenInputEvents,
  restore: false,
}).make({
  init: () => ({ revision: ZERO, back: ZERO, draft: [] }),
  update: {
    Wrote: (step, { edited: { value, revision } }) =>
      step.evolve({ revision, back: ZERO, draft: [] }).emit(TokenInputEvents.Changed({ value })),
    Recalled: (step, { by }) => recalled(step, by),
    Sent: (step) =>
      step
        .evolve({ back: ZERO, draft: [] })
        .emit(TokenInputEvents.Submitted({ value: step.props.value })),
  },
  parts: (part, { revision }) => {
    const { props } = part;
    const { value, label, name, submitOn = "never", history = [], disabled = false } = props;
    const text = plainText(value);
    const recalls = Arr.isReadonlyArrayNonEmpty(history);
    const locked = disabled || props.readOnly === true;
    return {
      text,
      field: part.part("div", (element) =>
        element
          .attrs({
            role: "textbox",
            contenteditable: ["plaintext-only", "false"][Number(locked)],
            tabindex: "0",
            "aria-multiline": truth(submitOn !== "enter"),
            "aria-label": label,
            "aria-placeholder": props.placeholder,
            "aria-disabled": said(disabled),
            "aria-readonly": said(props.readOnly),
            "aria-invalid": said(props.invalid),
            "aria-required": said(props.required),
            "data-empty": flag(Str.isEmpty(text)),
            "data-placeholder": props.placeholder,
          })
          .forward(ownStyle({ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }))
          .onMount(
            pipe(
              EditTokens({ value, revision, submitOn, recalls }),
              Mount.map((told) => heard(told)),
            ),
          ),
      ),
      hidden: part.part("input", (element) => element.attrs({ type: "hidden", name }).value(text)),
    };
  },
});

const asSegments = (given: string | readonly Segment[]): readonly Segment[] => {
  if (Predicate.isString(given)) {
    return [TextSegment.Words({ text: given })];
  }
  return tidied(given);
};

/** @stability experimental */
export const TokenInput = describePart(Headless, {
  kind: "token-input",
  anchors: ["field"],
  face: (props) => ({ ...locksOf(props), value: plainText(props.value) }),
  actions: {
    set: sets(
      "Write the whole text, as a string or as pieces of words and tokens.",
      Schema.Union([Schema.String, Written]),
      (_props: Props, given) =>
        Result.succeed(TokenInputEvents.Changed({ value: asSegments(given) })),
    ),
    submit: does("Send what is written.", ({ value }: Props) =>
      TokenInputEvents.Submitted({ value }),
    ),
  },
});
