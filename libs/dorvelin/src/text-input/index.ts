import { Boolean as Bool, Schema, String as Str, pipe } from "effect";
import { Command, UiSchema } from "effect/ui";
import { Html, HtmlCommand } from "effect/ui/html";
import { Input as KitInput } from "effect/ui/kit";
import type { InputProps as KitInputProps } from "effect/ui/kit";

import { locksOf } from "#/describe-choices/index.ts";
import { describeElement, describePart, does, sets } from "#/describe-part/index.ts";
import { flag, only, shownWhen } from "#/flag.ts";

import { GrowField } from "./grow-field.ts";

/** @stability experimental */
export const Input = describeElement(
  KitInput,
  {
    kind: "input",
    anchors: [],
    handler: "onUpdate",
    face: ({ value, disabled }: KitInputProps) => ({ value, disabled }),
    actions: { set: sets("Replace the text.", Schema.String, (_props, value) => ({ value })) },
  },
  ({ props = { value: "" } }) => props,
);

/**
 * @hime5 dorvelin.text-input.submit-key
 * @stability experimental
 */
export const SubmitKey = Schema.Literals(["enter", "mod+enter", "none"]);

/**
 * @hime5 dorvelin.text-input.props
 * @stability experimental
 */
export const TextInputProps = Schema.Struct({
  value: Schema.String,
  submitKey: Schema.optional(SubmitKey),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
});

type Props = typeof TextInputProps.Type;

/**
 * @hime5 dorvelin.text-input.events
 * @stability experimental
 */
export const TextInputEvents = UiSchema.TaggedEnum({
  Updated: { value: Schema.String },
  Submitted: { value: Schema.String },
});

/** @stability experimental */
export const textInputEvents = (): typeof TextInputEvents => TextInputEvents;

/** @hime5 dorvelin.text-input.message */
const TextInputMessage = UiSchema.TaggedEnum({
  Typed: { value: Schema.String },
  Cleared: {},
  Submitted: {},
});

type Message = typeof TextInputMessage.Type;

/** @hime5 dorvelin.text-input.field-ref */
const Field = Html.ref("DorvelinTextInputField", "input");

/** @hime5 dorvelin.text-input.area-ref */
const Area = Html.ref("DorvelinTextInputArea", "textarea");

const typed = ({ value }: Html.ValuePayload): Message => TextInputMessage.Typed({ value });

const submits =
  ({ submitKey = "none" }: Props) =>
  ({ key, shift, ctrl, meta, composing }: Html.KeyPayload): Message | undefined => {
    const enter = key === "Enter" && !composing && !shift;
    const wanted = Bool.match(ctrl || meta, {
      onTrue: () => submitKey !== "none",
      onFalse: () => submitKey === "enter",
    });
    return only(enter && wanted, TextInputMessage.Submitted());
  };

/** @hime5 dorvelin.text-input.kept */
const KEPT = { preventDefault: true } as const;

/** @hime5 dorvelin.text-input.headless */
const Headless = Html.component({
  name: "DorvelinTextInput",
  props: TextInputProps,
  model: Schema.Struct({}),
  message: TextInputMessage,
  events: TextInputEvents,
  restore: false,
}).make({
  init: () => ({}),
  update: {
    Typed: (step, { value }) => step.emit(TextInputEvents.Updated({ value })),
    Cleared: (step) =>
      step
        .run(pipe(HtmlCommand.Focus.make({ ref: Field }), Command.asNoop))
        .run(pipe(HtmlCommand.Focus.make({ ref: Area }), Command.asNoop))
        .emit(TextInputEvents.Updated({ value: "" })),
    Submitted: (step) => step.emit(TextInputEvents.Submitted({ value: step.props.value })),
  },
  parts: (part) => {
    const { value, disabled = false, readOnly = false, required = false } = part.props;
    const filled = Str.isNonEmpty(value) && !disabled && !readOnly;
    const states = {
      readonly: flag(readOnly),
      required: flag(required),
      disabled: flag(disabled),
      "data-disabled": flag(disabled),
      "data-filled": flag(filled),
    };
    const submit = submits(part.props);
    return {
      filled,
      input: part.part("input", (element) =>
        element
          .attrs(states)
          .prop("value", value)
          .on("input", typed)
          .on("keydown", submit, KEPT)
          .ref(Field),
      ),
      textarea: part.part("textarea", (element) =>
        element
          .attrs(states)
          .prop("value", value)
          .on("input", typed)
          .on("keydown", submit, KEPT)
          .ref(Area)
          .onMount(GrowField({ value })),
      ),
      clear: shownWhen(
        filled,
        part.part("button", (element) =>
          element.attr("type", "button").on("click", TextInputMessage.Cleared()),
        ),
      ),
    };
  },
});

/** @stability experimental */
export const TextInput = describePart(Headless, {
  kind: "text-input",
  anchors: ["input", "textarea"],
  face: (props) => ({ ...locksOf(props), value: props.value }),
  actions: {
    set: sets("Replace the text.", Schema.String, (_props, value) =>
      TextInputEvents.Updated({ value }),
    ),
    submit: does("Submit the text it holds now.", ({ value }) =>
      TextInputEvents.Submitted({ value }),
    ),
  },
});
