import { Array as Arr, Predicate, Result, Schema, String as Str, pipe } from "effect";
import { Mount } from "effect/ui";
import { Html } from "effect/ui/html";

import { isLocked, locksOf } from "#/describe-choices/index.ts";
import { describePart, does, sets } from "#/describe-part/index.ts";
import { flag, only, said, truth } from "#/flag.ts";
import { ownStyle } from "#/own-style.ts";

import { EditTokens } from "./edit-tokens.ts";
import { TextSegment, plainText, tidied } from "./segments.ts";
import type { Segment } from "./segments.ts";
import {
  FRESH,
  TokenInputEvents,
  TokenInputProps,
  TokenMessage,
  TokenModel,
  Written,
  heard,
  recalled,
} from "./state.ts";
import type { Props } from "./state.ts";

export { tokenInputEvents } from "./state.ts";

export {
  plainText,
  textPut,
  tokenPut,
  wordsPut,
  inputTokenSchema,
  textSegmentSchema,
} from "./segments.ts";

/** @hime5 dorvelin.token-input.headless */
const Headless = Html.component({
  name: "TokenInput",
  props: TokenInputProps,
  model: TokenModel,
  message: TokenMessage,
  events: TokenInputEvents,
  restore: false,
}).make({
  init: () => ({ revision: 0, ...FRESH }),
  update: {
    Wrote: (step, { edited: { value, revision } }) =>
      step.evolve({ revision, ...FRESH }).emit(TokenInputEvents.Changed({ value })),
    Recalled: (step, { by }) => recalled(step, by),
    Sent: (step) =>
      step.evolve(FRESH).emit(TokenInputEvents.Submitted({ value: step.props.value })),
  },
  parts: (part, { revision }) => {
    const { props } = part;
    const { value, label, name, submitKey = "never", history = [], disabled = false } = props;
    const text = plainText(value);
    const recalls = Arr.isReadonlyArrayNonEmpty(history);
    const locked = isLocked(props);
    return {
      text,
      field: part.part("div", (element) =>
        element
          .attrs({
            role: "textbox",
            contenteditable: ["plaintext-only", "false"][Number(locked)],
            tabindex: only(!disabled, "0"),
            "aria-multiline": truth(submitKey !== "enter"),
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
              EditTokens({ value, revision, submitKey, recalls, locked }),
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
