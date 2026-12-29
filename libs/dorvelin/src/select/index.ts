import { Array as Arr, Result, Schema, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Select as KitSelect,
  SelectEvents as KitSelectEvents,
  SelectProps as KitSelectProps,
  makeSelect as KitmakeSelect,
} from "effect/ui/kit";

import { OneOrMany, locksOf, opens } from "#/describe-choices/index.ts";
import { describeAs, describePart, sets } from "#/describe-part/index.ts";
import type { PartDescriptor } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import type { Keyed, PickedItem } from "#/keyed-item.ts";
import {
  allMarks,
  allState,
  clickedIn,
  pickedFrom,
  selectAllItem,
  valuesIn,
} from "#/pick-many/index.ts";
import { SheetBelow, SheetFields } from "#/sheet/index.ts";

/**
 * @hime5 dorvelin.select.props
 * @stability experimental
 */
export const SelectProps = Schema.Struct({
  ...KitSelectProps.fields,
  ...SheetFields,
  selectAll: Schema.optional(Schema.String),
});

type Event = typeof KitSelectEvents.Type;

/** @hime5 dorvelin.select.message */
const SelectMessage = UiSchema.TaggedEnum({ Asked: { event: KitSelectEvents } });

const asked = (props: typeof SelectProps.Type, event: Event): Event => {
  if (props.multiple !== true || !KitSelectEvents.guards.Picked(event)) {
    return event;
  }
  return KitSelectEvents.Picked({ ...event, value: pickedFrom(props, valuesIn(event.value)) });
};

const pressed = (value: string | readonly string[] | null): Event =>
  KitSelectEvents.Picked({ value, reason: "item-press" });

/** @hime5 dorvelin.select.headless */
const Headless = Html.component({
  name: "DorvelinSelect",
  props: SelectProps,
  model: Schema.Null,
  message: SelectMessage,
  events: KitSelectEvents,
  restore: false,
}).make({
  init: stateless,
  update: { Asked: (step, { event }) => step.emit(event) },
  parts: (part) => {
    const { sheet, selectAll: _all, ...props } = part.props;
    const items = pipe(selectAllItem(part.props), Arr.appendAll(props.items));
    const marked = part.part("div", (element, value: string) =>
      element.attrs(allMarks(part.props, value)),
    );
    return part.child(KitSelect, {
      props: { ...props, items },
      onEmit: (event) => SelectMessage.Asked({ event: asked(part.props, event) }),
      parts: (select) => ({
        ...select,
        item: View.wrapPart(
          marked,
          <Element extends Keyed>(option: PickedItem<Element>): ReturnType<Element["attr"]> =>
            marked(select.item(option), option.value),
        ),
        items,
        everything: allState(part.props),
        popup: part.part(select.popup, (element) => element.onMount(SheetBelow({ sheet }))),
      }),
    });
  },
});

/** @hime5 dorvelin.select.descriptor */
const SELECT: PartDescriptor<typeof SelectProps.Type, Event> = {
  kind: "select",
  anchors: ["trigger", "popup"],
  items: ["item"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    options: props.items,
    open: props.open,
  }),
  actions: {
    set: sets(
      "Pick an option, or the options of a list that takes several.",
      OneOrMany,
      (props, value) => pipe(clickedIn(props, value), Result.map(pressed)),
    ),
    open: opens(
      () => KitSelectEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitSelectEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
};

/** @stability experimental */
export const Select = describePart(Headless, SELECT);

/** @stability experimental */
export const makeSelect: typeof KitmakeSelect = (options) =>
  describeAs(KitmakeSelect(options), SELECT);
