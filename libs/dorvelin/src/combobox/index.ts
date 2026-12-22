import { Array as Arr, Option, Predicate, Result, Schema, String as Str, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Combobox as KitCombobox,
  ComboboxEvents as KitComboboxEvents,
  ComboboxProps as KitComboboxProps,
} from "effect/ui/kit";
import type { ComboboxItem as KitComboboxItem } from "effect/ui/kit";

import { OneOrMany, choicesIn, locksOf, opens } from "#/describe-choices/index.ts";
import { describePart, does, sets, takes } from "#/describe-part/index.ts";
import { flag, said, shownWhen } from "#/flag.ts";
import {
  LOADING_OPTION,
  MoreEvents,
  MoreFields,
  NearEnd,
  SELECT_ALL,
  SheetFields,
  allState,
  asSheet,
  isFull,
  pickedFrom,
  sheetChanges,
  valuesIn,
  withinLimit,
} from "#/listbox-extras/index.ts";

/** @hime5 dorvelin.combobox.create */
const CREATE = "dorvelin:create";

/**
 * @hime5 dorvelin.combobox.props
 * @stability experimental
 */
export const ComboboxProps = Schema.Struct({
  ...KitComboboxProps.fields,
  ...MoreFields,
  ...SheetFields,
  selectAll: Schema.optional(Schema.String),
  create: Schema.optional(Schema.String),
  max: Schema.optional(Schema.Finite),
  busy: Schema.optional(Schema.Boolean),
});

/** @hime5 dorvelin.combobox.create-events */
const CreateEvents = UiSchema.TaggedEnum({ Created: { text: Schema.String } });

/**
 * @hime5 dorvelin.combobox.events
 * @stability experimental
 */
export const ComboboxEvents = Schema.Union([KitComboboxEvents, MoreEvents, CreateEvents]);

type Props = typeof ComboboxProps.Type;

type Event = typeof ComboboxEvents.Type;

/** @hime5 dorvelin.combobox.message */
const ComboboxMessage = UiSchema.TaggedEnum({
  Asked: { event: KitComboboxEvents },
  ReachedEnd: {},
  MatchedSheet: { matches: Schema.Boolean },
});

const poolOf = (props: Props): Parameters<typeof allState>[number] => ({
  items: props.items,
  chosen: valuesIn(props.value),
  limit: props.max,
});

const allItem = (props: Props): readonly KitComboboxItem[] =>
  pipe(
    Option.fromUndefinedOr(props.selectAll),
    Option.filter(() => props.multiple === true),
    Option.map((label) => ({ value: SELECT_ALL, label })),
    Option.toArray,
  );

const typedIn = ({ inputValue }: Props): string => Str.trim(inputValue);

const createItem = (props: Props): readonly KitComboboxItem[] => {
  const text = typedIn(props);
  const known = pipe(
    props.items,
    Arr.some(({ label }) => Str.toLowerCase(label) === Str.toLowerCase(text)),
  );
  return pipe(
    Option.fromUndefinedOr(props.create),
    Option.filter(() => Str.isNonEmpty(text) && !known && !isFull(poolOf(props))),
    Option.map((label) => ({ value: CREATE, label: `${label} "${text}"` })),
    Option.toArray,
  );
};

const listed = (props: Props, items: readonly KitComboboxItem[]): readonly KitComboboxItem[] => [
  ...allItem(props),
  ...withinLimit(items, poolOf(props)),
  ...createItem(props),
];

const pickedEvent = (
  props: Props,
  event: Extract<typeof KitComboboxEvents.Type, { readonly _tag: "Picked" }>,
): Event => {
  const values = valuesIn(event.value);
  if (Arr.contains(values, CREATE)) {
    return CreateEvents.Created({ text: typedIn(props) });
  }
  if (props.multiple === true) {
    return KitComboboxEvents.Picked({ ...event, value: pickedFrom(poolOf(props), values) });
  }
  return event;
};

const asked = (props: Props, event: typeof KitComboboxEvents.Type): Event =>
  KitComboboxEvents.matchOrElse(
    event,
    { Picked: (picked) => pickedEvent(props, picked) },
    (): Event => event,
  );

/** @hime5 dorvelin.combobox.headless */
const Headless = Html.component({
  name: "DorvelinCombobox",
  props: ComboboxProps,
  model: Schema.Struct({ sheet: Schema.Boolean }),
  message: ComboboxMessage,
  events: ComboboxEvents,
  restore: false,
}).make({
  init: () => ({ sheet: false }),
  update: {
    Asked: (step, { event }) => step.emit(asked(step.props, event)),
    ReachedEnd: (step) => step.emit(MoreEvents.RequestedMore()),
    MatchedSheet: (step, { matches }) => step.evolve({ sheet: matches }),
  },
  subscriptions: ({ props }) =>
    sheetChanges(props.sheet, (matches) => ComboboxMessage.MatchedSheet({ matches })),
  parts: (part, { sheet }) => {
    const { more, loading = false, busy, filteredItems, ...given } = part.props;
    const { sheet: _query, selectAll: _all, create: _create, max: _max, ...props } = given;
    const nearEnd = NearEnd({ count: Arr.length(props.items), loading });
    const end = part.part("div", (element) =>
      element.attrs({ ...LOADING_OPTION, "data-loading": flag(loading) }).onMount(
        pipe(
          nearEnd,
          Mount.map(() => ComboboxMessage.ReachedEnd()),
        ),
      ),
    );
    return part.child(KitCombobox, {
      props: {
        ...props,
        items: listed(part.props, props.items),
        filteredItems: pipe(
          Option.fromUndefinedOr(filteredItems),
          Option.map((items) => listed(part.props, items)),
          Option.getOrUndefined,
        ),
        modal: props.modal === true || sheet,
      },
      onEmit: (event) => ComboboxMessage.Asked({ event }),
      parts: (combobox) => ({
        ...combobox,
        sheet,
        everything: allState(poolOf(part.props)),
        full: isFull(poolOf(part.props)),
        popup: part.part(combobox.popup, (element) => asSheet(element, sheet)),
        list: part.part(combobox.list, (element) => element.attr("aria-busy", said(busy))),
        busy: part.part("div", (element) =>
          element.attrs({ role: "status", "data-busy": flag(busy) }),
        ),
        more: shownWhen(more === true, end),
      }),
    });
  },
});

const whole = (props: Props, picked: readonly string[]): readonly string[] | string | null => {
  if (props.multiple === true) {
    return picked;
  }
  return pipe(Arr.head(picked), Option.getOrNull);
};

const chosenIn = (
  props: Props,
  values: readonly string[],
): Result.Result<string | readonly string[] | null, string> =>
  choicesIn(props.items, values, (picked) => whole(props, picked));

const pressed = (value: string | readonly string[] | null): Event =>
  KitComboboxEvents.Picked({ value, reason: "item-press" });

const limited = (
  props: Props,
  value: string | readonly string[],
): Result.Result<readonly string[], string> => {
  const values = valuesIn(value);
  const most = props.max ?? Number.POSITIVE_INFINITY;
  if (Arr.length(values) > most) {
    return Result.fail(`at most ${most} values can be picked`);
  }
  return Result.succeed(values);
};

/** @stability experimental */
export const Combobox = describePart(Headless, {
  kind: "combobox",
  anchors: ["input", "trigger", "popup"],
  items: ["item"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    text: props.inputValue,
    options: props.items,
    open: props.open,
    more: props.more,
  }),
  actions: {
    set: sets(
      "Pick an option, or the options of a list that takes several.",
      OneOrMany,
      (props, value) =>
        pipe(
          limited(props, value),
          Result.flatMap((values) => chosenIn(props, values)),
          Result.map(pressed),
        ),
    ),
    type: takes("Type into the field to filter the options.", Schema.String, (_props, inputValue) =>
      KitComboboxEvents.RequestedInputValue({ inputValue, reason: "input-change" }),
    ),
    create: takes("Add a value that is not an option.", Schema.String, (props, text) => {
      if (Predicate.isUndefined(props.create)) {
        return Result.fail("this field takes only its options");
      }
      return Result.succeed(CreateEvents.Created({ text }));
    }),
    open: opens(
      () => KitComboboxEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitComboboxEvents.RequestedClose({ reason: "escape-key" }),
    ),
    more: does("Load more options.", () => MoreEvents.RequestedMore()),
  },
});
