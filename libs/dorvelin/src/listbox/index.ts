import { Array as Arr, Option, Result, Schema, pipe } from "effect";
import { UiSchema } from "effect/ui";
import type { Component } from "effect/ui";
import { Html } from "effect/ui/html";
import { DirectionProvider, ListNavigation, Typeahead } from "effect/ui/kit";

import {
  ActiveModel,
  KeyPress,
  RESTING,
  ShowActive,
  between,
  enabledRows,
  isRightToLeft,
  readKey,
  shownActive,
  steppedTo,
  switched,
  typedTo,
} from "#/active-list/index.ts";
import type { Active } from "#/active-list/index.ts";
import { OneOrMany, locksOf } from "#/describe-choices/index.ts";
import { describePart, does, sets } from "#/describe-part/index.ts";
import { flag, only, said, truth } from "#/flag.ts";
import { allState, chosenIn, pickedFrom, valuesIn, withinLimit } from "#/listbox-extras/index.ts";

/**
 * @hime5 dorvelin.listbox.item
 * @stability experimental
 */
export const ListboxItem = Schema.Struct({
  value: Schema.String,
  label: Schema.String,
  disabled: Schema.optional(Schema.Boolean),
});

/**
 * @hime5 dorvelin.listbox.props
 * @stability experimental
 */
export const ListboxProps = Schema.Struct({
  items: Schema.Array(ListboxItem),
  value: Schema.NullOr(OneOrMany),
  multiple: Schema.optional(Schema.Boolean),
  max: Schema.optional(Schema.Finite),
  label: Schema.optional(Schema.String),
  orientation: Schema.optional(ListNavigation.Orientation),
  pickOnMove: Schema.optional(Schema.Boolean),
  disabled: Schema.optional(Schema.Boolean),
  readOnly: Schema.optional(Schema.Boolean),
  required: Schema.optional(Schema.Boolean),
});

type Props = typeof ListboxProps.Type;

/**
 * @hime5 dorvelin.listbox.events
 * @stability experimental
 */
export const ListboxEvents = UiSchema.TaggedEnum({
  Picked: { value: Schema.NullOr(OneOrMany) },
});

type Event = typeof ListboxEvents.Type;

/** @hime5 dorvelin.listbox.message */
const ListboxMessage = UiSchema.TaggedEnum({
  Keyed: { press: KeyPress, rtl: Schema.Boolean },
  Pressed: { value: Schema.String, extend: Schema.Boolean },
  Rested: {},
});

type Step = Component.Update<Active, typeof ListboxMessage.Type, Event, Props>;

type Stepped = ReturnType<Step["emit"]>;

const isLocked = ({ disabled = false, readOnly = false }: Props): boolean => disabled || readOnly;

const pickedEvent = (props: Props, values: readonly string[]): Event => {
  if (props.multiple === true) {
    return ListboxEvents.Picked({ value: pickedFrom(props, values) });
  }
  return ListboxEvents.Picked({ value: pipe(Arr.last(values), Option.getOrNull) });
};

const activeIn = ({ items, value }: Props, active: string | null): Option.Option<string> =>
  shownActive(items, active, valuesIn(value));

/** @hime5 dorvelin.listbox.picking */
interface Picking {
  readonly value: string;
  readonly extend: boolean;
  readonly anchor?: string | null;
}

const picking = (step: Step, { value, extend, anchor = step.model.anchor }: Picking): Stepped => {
  const { props } = step;
  if (props.multiple !== true) {
    return step.evolve({ active: value, anchor: value }).emit(pickedEvent(props, [value]));
  }
  if (extend) {
    const range = between(props.items, anchor, value);
    return step.evolve({ active: value, anchor }).emit(pickedEvent(props, range));
  }
  const values = switched(valuesIn(props.value), value);
  return step.evolve({ active: value, anchor: value }).emit(pickedEvent(props, values));
};

const everyValue = (props: Props): readonly string[] => {
  if (allState(props) === "all") {
    return [];
  }
  return pipe(
    enabledRows(props.items),
    Arr.map(({ value }) => value),
  );
};

const moving = (
  step: Step,
  { key, extend, rtl }: Readonly<{ key: string; extend: boolean; rtl: boolean }>,
): Stepped => {
  const { items, multiple = false, pickOnMove = false, orientation } = step.props;
  const from = Option.getOrNull(activeIn(step.props, step.model.active));
  return pipe(
    steppedTo(items, { from, key, orientation, rtl }),
    Option.match({
      onNone: () => step.evolve({}),
      onSome: (value) => {
        if ((multiple && extend) || (!multiple && pickOnMove)) {
          return picking(step, { value, extend, anchor: step.model.anchor ?? from });
        }
        return step.evolve({ active: value, anchor: value });
      },
    }),
  );
};

const keyed = (step: Step, press: typeof KeyPress.Type, rtl: boolean): Stepped =>
  KeyPress.match(press, {
    All: () => step.emit(pickedEvent(step.props, everyValue(step.props))),
    Pick: ({ extend }) =>
      pipe(
        activeIn(step.props, step.model.active),
        Option.match({
          onNone: () => step.evolve({}),
          onSome: (value) => picking(step, { value, extend }),
        }),
      ),
    Move: ({ key, extend }) => moving(step, { key, extend, rtl }),
    Write: ({ key }) =>
      step
        .evolve(typedTo(step.props.items, step.model, key))
        .run(Typeahead.waitReset(() => ListboxMessage.Rested())),
  });

const listState = (
  props: Props,
): Readonly<
  Record<
    "aria-multiselectable" | "aria-disabled" | "aria-readonly" | "aria-required",
    "true" | undefined
  >
> & { readonly "aria-label": string | undefined } => ({
  "aria-label": props.label,
  "aria-multiselectable": said(props.multiple),
  "aria-disabled": said(props.disabled),
  "aria-readonly": said(props.readOnly),
  "aria-required": said(props.required),
});

const isClosed = (items: Props["items"], value: string): boolean =>
  pipe(
    items,
    Arr.some((item) => item.value === value && item.disabled === true),
  );

/** @hime5 dorvelin.listbox.headless */
const Headless = Html.component({
  name: "Listbox",
  props: ListboxProps,
  model: ActiveModel,
  message: ListboxMessage,
  events: ListboxEvents,
  reads: { direction: { provider: DirectionProvider, optional: true } },
  restore: false,
}).make({
  init: () => RESTING,
  update: {
    Keyed: (step, { press, rtl }) => keyed(step, press, rtl),
    Pressed: (step, { value, extend }) => picking(step, { value, extend }),
    Rested: (step) => step.evolve({ typing: Typeahead.reset(step.model.typing) }),
  },
  parts: (part, model) => {
    const { props } = part;
    const { items, value, multiple = false, disabled = false, orientation = "vertical" } = props;
    const picked = valuesIn(value);
    const active = Option.getOrNull(activeIn(props, model.active));
    const rtl = isRightToLeft(part.reads.direction);
    const open = withinLimit(items, { value, max: only(multiple, props.max) });
    const press = (event: Html.KeyPayload): typeof ListboxMessage.Type | undefined =>
      pipe(
        readKey(event, { typing: model.typing, multiple, orientation }),
        Option.filter(() => !isLocked(props)),
        Option.map((given) => ListboxMessage.Keyed({ press: given, rtl })),
        Option.getOrUndefined,
      );
    return {
      items: open,
      active,
      all: allState(props),
      root: part.part("div", (element) =>
        element
          .attrs({
            ...listState(props),
            role: "listbox",
            tabindex: "0",
            "aria-orientation": orientation,
            "aria-activedescendant": only(active !== null, part.id("option", active ?? "")),
          })
          .on("keydown", press, { preventDefault: true }),
      ),
      option: part.part("div", (element, option: string) => {
        const closed = isClosed(open, option);
        return element
          .attrs({
            id: part.id("option", option),
            role: "option",
            "aria-selected": truth(Arr.contains(picked, option)),
            "aria-disabled": said(closed || disabled),
            "data-active": flag(option === active),
            "data-selected": flag(Arr.contains(picked, option)),
          })
          .onMount(ShowActive({ active: option === active }))
          .on("click", ({ shift }) =>
            only(
              !closed && !isLocked(props),
              ListboxMessage.Pressed({ value: option, extend: shift && multiple }),
            ),
          );
      }),
    };
  },
});

/** @stability experimental */
export const Listbox = describePart(Headless, {
  kind: "listbox",
  anchors: ["root"],
  items: ["option"],
  face: (props) => ({ ...locksOf(props), value: props.value, options: props.items }),
  actions: {
    set: sets(
      "Pick a value, or several where it takes several.",
      OneOrMany,
      (props: Props, value) =>
        pipe(
          chosenIn(props, value),
          Result.map((picked) => ListboxEvents.Picked({ value: picked })),
        ),
    ),
    all: does("Pick every value, or none when all are picked.", (props) => {
      if (props.multiple !== true) {
        return Result.fail("it takes one value");
      }
      return Result.succeed(pickedEvent(props, everyValue(props)));
    }),
  },
});
