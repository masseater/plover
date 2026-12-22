import { Array as Arr, Option, Result, Schema, pipe } from "effect";
import { Mount, UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Select as KitSelect,
  SelectEvents as KitSelectEvents,
  SelectProps as KitSelectProps,
} from "effect/ui/kit";

import { OneOrMany, choicesIn, locksOf, opens } from "#/describe-choices/index.ts";
import { describePart, does, sets } from "#/describe-part/index.ts";
import { flag, shownWhen } from "#/flag.ts";
import {
  LOADING_OPTION,
  MoreEvents,
  MoreFields,
  NearEnd,
  SELECT_ALL,
  SheetFields,
  allState,
  asSheet,
  pickedFrom,
  sheetChanges,
  valuesIn,
} from "#/listbox-extras/index.ts";

/**
 * @hime5 dorvelin.select.props
 * @stability experimental
 */
export const SelectProps = Schema.Struct({
  ...KitSelectProps.fields,
  ...MoreFields,
  ...SheetFields,
  selectAll: Schema.optional(Schema.String),
});

type Props = typeof SelectProps.Type;

/**
 * @hime5 dorvelin.select.events
 * @stability experimental
 */
export const SelectEvents = Schema.Union([KitSelectEvents, MoreEvents]);

/** @hime5 dorvelin.select.message */
const SelectMessage = UiSchema.TaggedEnum({
  Asked: { event: KitSelectEvents },
  ReachedEnd: {},
  MatchedSheet: { matches: Schema.Boolean },
});

const pooled = (props: Props): Parameters<typeof allState>[number] => ({
  items: props.items,
  chosen: valuesIn(props.value),
});

const listed = (props: Props): typeof props.items =>
  pipe(
    Option.fromUndefinedOr(props.selectAll),
    Option.filter(() => props.multiple === true),
    Option.map((label) => ({ value: SELECT_ALL, label })),
    Option.toArray,
    Arr.appendAll(props.items),
  );

const whole = (props: Props, picked: readonly string[]): readonly string[] | string | null => {
  if (props.multiple === true) {
    return picked;
  }
  return pipe(Arr.head(picked), Option.getOrNull);
};

const chosenIn = (
  props: Props,
  value: string | readonly string[],
): Result.Result<string | readonly string[] | null, string> =>
  choicesIn(props.items, valuesIn(value), (picked) => whole(props, picked));

const pressed = (value: string | readonly string[] | null): typeof KitSelectEvents.Type =>
  KitSelectEvents.Picked({ value, reason: "item-press" });

const asked = (props: Props, event: typeof KitSelectEvents.Type): typeof KitSelectEvents.Type =>
  KitSelectEvents.matchOrElse(
    event,
    {
      Picked: (picked) => {
        if (props.multiple === true) {
          const values = valuesIn(picked.value);
          const value = pickedFrom(pooled(props), values);
          return KitSelectEvents.Picked({ ...picked, value });
        }
        return picked;
      },
    },
    () => event,
  );

/** @hime5 dorvelin.select.headless */
const Headless = Html.component({
  name: "DorvelinSelect",
  props: SelectProps,
  model: Schema.Struct({ sheet: Schema.Boolean }),
  message: SelectMessage,
  events: SelectEvents,
  restore: false,
}).make({
  init: () => ({ sheet: false }),
  update: {
    Asked: (step, { event }) => step.emit(asked(step.props, event)),
    ReachedEnd: (step) => step.emit(MoreEvents.RequestedMore()),
    MatchedSheet: (step, { matches }) => step.evolve({ sheet: matches }),
  },
  subscriptions: ({ props }) =>
    sheetChanges(props.sheet, (matches) => SelectMessage.MatchedSheet({ matches })),
  parts: (part, { sheet }) => {
    const { more, loading = false, sheet: _query, selectAll: _all, ...props } = part.props;
    const items = listed(part.props);
    const everything = allState(pooled(part.props));
    const nearEnd = NearEnd({ count: Arr.length(items), loading });
    const end = part.part("div", (element) =>
      element.attrs({ ...LOADING_OPTION, "data-loading": flag(loading) }).onMount(
        pipe(
          nearEnd,
          Mount.map(() => SelectMessage.ReachedEnd()),
        ),
      ),
    );
    return part.child(KitSelect, {
      props: {
        ...props,
        items,
        alignItemWithTrigger: props.alignItemWithTrigger === true && !sheet,
        modal: props.modal === true || sheet,
      },
      onEmit: (event) => SelectMessage.Asked({ event }),
      parts: (select) => ({
        ...select,
        items,
        sheet,
        everything,
        popup: part.part(select.popup, (element) => asSheet(element, sheet)),
        more: shownWhen(more === true, end),
      }),
    });
  },
});

/** @stability experimental */
export const Select = describePart(Headless, {
  kind: "select",
  anchors: ["trigger", "popup"],
  items: ["item"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    options: props.items,
    open: props.open,
    more: props.more,
    busy: props.loading,
  }),
  actions: {
    set: sets(
      "Pick an option, or the options of a list that takes several.",
      OneOrMany,
      (props, value) => pipe(chosenIn(props, value), Result.map(pressed)),
    ),
    open: opens(
      () => KitSelectEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitSelectEvents.RequestedClose({ reason: "escape-key" }),
    ),
    more: does("Load more options.", () => MoreEvents.RequestedMore()),
  },
});
