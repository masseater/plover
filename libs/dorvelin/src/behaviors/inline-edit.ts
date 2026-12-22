import { Effect, Schema, String as Str, pipe } from "effect";
import { Component, Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";

import { describePart, sets } from "#/describe-part/index.ts";
import { flag, only, shownWhen } from "#/flag.ts";

/**
 * @hime5 dorvelin.behaviors.inline-edit-props
 * @stability experimental
 */
export const InlineEditProps = Schema.Struct({
  value: Schema.String,
  editing: Schema.Boolean,
  multiline: Schema.optional(Schema.Boolean),
  disabled: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.behaviors.inline-edit-events
 * @stability experimental
 */
export const InlineEditEvents = UiSchema.TaggedEnum({
  RequestedEdit: {},
  Committed: { value: Schema.String },
  Cancelled: {},
});

/** @hime5 dorvelin.behaviors.inline-edit-message */
const InlineEditMessage = UiSchema.TaggedEnum({
  Pressed: {},
  Typed: { value: Schema.String },
  Kept: {},
  Dropped: {},
  Left: {},
});

type Typed = typeof InlineEditMessage.Type;

const typed = ({ value }: Html.ValuePayload): Typed => InlineEditMessage.Typed({ value });

/** @hime5 dorvelin.behaviors.focus-field */
const FocusField = Mount.make(
  "DorvelinFocusField",
  { args: { when: Schema.Boolean } },
  (node: HTMLElement, { when }): Effect.Effect<Component.Noop> =>
    pipe(
      Effect.sync(() => {
        if (when) {
          node.focus();
        }
        if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) {
          node.select();
        }
      }),
      Effect.as(Component.noop),
    ),
);

/** @hime5 dorvelin.behaviors.inline-edit-headless */
const Headless = Html.component({
  name: "DorvelinInlineEdit",
  props: InlineEditProps,
  model: Schema.Struct({ draft: Schema.String, returning: Schema.Boolean }),
  message: InlineEditMessage,
  events: InlineEditEvents,
  restore: false,
}).make({
  init: ({ props }) => ({ draft: props.value, returning: false }),
  update: {
    Pressed: (step) =>
      step
        .evolve({ draft: step.props.value, returning: false })
        .emit(InlineEditEvents.RequestedEdit()),
    Typed: (step, { value }) => step.evolve({ draft: value }),
    Kept: (step) =>
      step
        .evolve({ returning: true })
        .emit(InlineEditEvents.Committed({ value: step.model.draft })),
    Dropped: (step) =>
      step.evolve({ draft: step.props.value, returning: true }).emit(InlineEditEvents.Cancelled()),
    Left: (step) => {
      if (step.model.returning || !step.props.editing) {
        return step.model;
      }
      return step.emit(InlineEditEvents.Committed({ value: step.model.draft }));
    },
  },
  parts: (part, { draft, returning }) => {
    const { value, editing, multiline = false, disabled = false } = part.props;
    const committing = ({ key, ctrl, meta, composing }: Html.KeyPayload): Typed | undefined => {
      if (key === "Escape") {
        return InlineEditMessage.Dropped();
      }
      const commits = key === "Enter" && !composing && (!multiline || ctrl || meta);
      return only(commits, InlineEditMessage.Kept());
    };
    return {
      editing,
      display: shownWhen(
        !editing,
        part.part("button", (element) =>
          element
            .attrs({ type: "button", "data-empty": flag(Str.isEmpty(value)) })
            .disabled(disabled)
            .on("click", InlineEditMessage.Pressed())
            .onMount(FocusField({ when: returning })),
        ),
      ),
      input: part.part("input", (element) =>
        element
          .value(draft)
          .on("input", typed)
          .on("keydown", committing, { preventDefault: true })
          .on("blur", InlineEditMessage.Left())
          .onMount(FocusField({ when: true })),
      ),
      textarea: part.part("textarea", (element) =>
        element
          .value(draft)
          .on("input", typed)
          .on("keydown", committing, { preventDefault: true })
          .on("blur", InlineEditMessage.Left())
          .onMount(FocusField({ when: true })),
      ),
    };
  },
});

/** @stability experimental */
export const InlineEdit = describePart(Headless, {
  kind: "inline-edit",
  anchors: ["display", "input", "textarea"],
  face: ({ value, editing, disabled }) => ({ value, open: editing, disabled }),
  actions: {
    set: sets("Replace the text.", Schema.String, (_props, value) =>
      InlineEditEvents.Committed({ value }),
    ),
  },
});
