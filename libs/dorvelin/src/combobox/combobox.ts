import {
  Function,
  Array as Arr,
  Option,
  Predicate,
  Result,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  Combobox as KitCombobox,
  ComboboxEvents as KitComboboxEvents,
  ComboboxProps as KitComboboxProps,
  makeCombobox as KitmakeCombobox,
} from "effect/ui/kit";
import type { ComboboxItem as KitComboboxItem } from "effect/ui/kit";

import { OneOrMany, faceOfPicker, opens } from "#/describe-choices/index.ts";
import { describeAs, describePart, sets, writes } from "#/describe-part/index.ts";
import type { PartAction, PartDescriptor } from "#/describe-part/index.ts";
import { flags, spoken } from "#/flag.ts";
import type { Keyed, PickedItem } from "#/keyed-item.ts";
import {
  allMarks,
  allState,
  chosenIn,
  isFull,
  pickedFrom,
  selectAllItem,
  valuesIn,
  withinLimit,
} from "#/pick-many/index.ts";
import { SheetBelow, SheetFields } from "#/sheet/index.ts";

/** @hime5 dorvelin.combobox.create */
const CREATE = "dorvelin:create";

/**
 * @hime5 dorvelin.combobox.props
 * @stability experimental
 */
export const ComboboxProps = Schema.Struct({
  ...KitComboboxProps.fields,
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
export const ComboboxEvents = Schema.Union([KitComboboxEvents, CreateEvents]);

/** @stability experimental */
export const comboboxEvents = (): typeof ComboboxEvents => ComboboxEvents;

type Props = typeof ComboboxProps.Type;

type Event = typeof ComboboxEvents.Type;

/** @hime5 dorvelin.combobox.message */
const ComboboxMessage = UiSchema.TaggedEnum({ Asked: { event: KitComboboxEvents } });

const typedIn = ({ inputValue }: Pick<Props, "inputValue">): string => Str.trim(inputValue);

type Creatable = Pick<Props, "items" | "create" | "inputValue" | "max" | "value">;

const createItem = (props: Creatable): readonly KitComboboxItem[] => {
  const text = typedIn(props);
  const known = pipe(
    props.items,
    Arr.some(({ label }) => Str.toLowerCase(label) === Str.toLowerCase(text)),
  );
  return pipe(
    Option.fromUndefinedOr(props.create),
    Option.filter(() => Str.isNonEmpty(text) && !known && !isFull(props)),
    Option.map((label) => ({ value: CREATE, label: `${label} "${text}"` })),
    Option.toArray,
  );
};

const listed = (props: Props, items: readonly KitComboboxItem[]): readonly KitComboboxItem[] => [
  ...selectAllItem(props),
  ...withinLimit(items, props),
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
    return KitComboboxEvents.Picked({ ...event, value: pickedFrom(props, values) });
  }
  return event;
};

const asked = (props: Props, event: typeof KitComboboxEvents.Type): Event =>
  KitComboboxEvents.matchOrElse(
    event,
    { Picked: (picked) => pickedEvent(props, picked) },
    (): Event => event,
  );

const Headless = Html.component({
  name: "DorvelinCombobox",
  props: ComboboxProps,
  model: Schema.Null,
  message: ComboboxMessage,
  events: ComboboxEvents,
  restore: false,
}).make({
  init: Function.constNull,
  update: { Asked: (step, { event }) => step.emit(asked(step.props, event)) },
  parts: (part) => {
    const { busy, filteredItems, sheet, ...given } = part.props;
    const { selectAll: _all, create: _create, max: _max, ...props } = given;
    const marked = part.part("div", (element, value: string) =>
      element.attrs(allMarks(part.props, value)),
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
      },
      onEmit: (event) => ComboboxMessage.Asked({ event }),
      parts: (combobox) => ({
        ...combobox,
        item: View.wrapPart(
          marked,
          <Element extends Keyed>(option: PickedItem<Element>): ReturnType<Element["attr"]> =>
            marked(combobox.item(option), option.value),
        ),
        everything: allState(part.props),
        full: isFull(part.props),
        popup: part.part(combobox.popup, (element) => element.onMount(SheetBelow({ sheet }))),
        list: part.part(combobox.list, (element) => element.attrs(spoken({ "aria-busy": busy }))),
        busy: part.part("div", (element) =>
          element.attrs({ role: "status", ...flags({ "data-busy": busy }) }),
        ),
      }),
    });
  },
});

const pressed = (value: string | readonly string[] | null): Event =>
  KitComboboxEvents.Picked({ value, reason: "item-press" });

/** @internal */
export const creates = <Made>(
  created: (text: string) => Made,
): PartAction<Omit<Creatable, "inputValue">, Made> =>
  writes("Add a value that is not an option.", (props, inputValue) => {
    if (Predicate.isUndefined(props.create)) {
      return Result.fail("this field takes only its options");
    }
    if (Arr.isReadonlyArrayEmpty(createItem({ ...props, inputValue }))) {
      return Result.fail("the value is already an option, or no more can be picked");
    }
    return Result.succeed(created(typedIn({ inputValue })));
  });

/** @hime5 dorvelin.combobox.descriptor */
const COMBOBOX: PartDescriptor<Props, Event> = {
  kind: "combobox",
  anchors: ["input", "trigger", "popup"],
  items: ["item"],
  face: (props) => ({
    ...faceOfPicker(props),
    text: props.inputValue,
  }),
  actions: {
    set: sets("Pick an option, or several where it takes them.", OneOrMany, (props, value) =>
      pipe(chosenIn(props, value), Result.map(pressed)),
    ),
    type: writes("Type into the field to filter the options.", (_props, inputValue) =>
      KitComboboxEvents.RequestedInputValue({ inputValue, reason: "input-change" }),
    ),
    create: creates((text) => CreateEvents.Created({ text })),
    open: opens(
      () => KitComboboxEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitComboboxEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
};

/** @stability experimental */
export const Combobox = describePart(Headless, COMBOBOX);

/** @stability experimental */
export const makeCombobox: typeof KitmakeCombobox = (options) =>
  describeAs(KitmakeCombobox(options), COMBOBOX);
