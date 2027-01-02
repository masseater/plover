import { Array as Arr, Option, Predicate, Result, Schema, pipe } from "effect";
import {
  Accordion as KitAccordion,
  AccordionEvents as KitAccordionEvents,
  AccordionItem as KitAccordionItem,
  Checkbox as KitCheckbox,
  CheckboxEvents as KitCheckboxEvents,
  CheckboxGroup as KitCheckboxGroup,
  CheckboxGroupEvents as KitCheckboxGroupEvents,
  RadioGroup as KitRadioGroup,
  RadioGroupEvents as KitRadioGroupEvents,
  SortableGroup as KitSortableGroup,
  SortableGroupEvents as KitSortableGroupEvents,
  SortableList as KitSortableList,
  SortableListEvents as KitSortableListEvents,
  Tabs as KitTabs,
  TabsEvents as KitTabsEvents,
  ToggleGroup as KitToggleGroup,
  ToggleGroupEvents as KitToggleGroupEvents,
  Toolbar as KitToolbar,
  makeRadioGroup as KitmakeRadioGroup,
  makeTabs as KitmakeTabs,
  makeToggleGroup as KitmakeToggleGroup,
} from "effect/ui/kit";
import type {
  AccordionProps as KitAccordionProps,
  RadioGroupProps as KitRadioGroupProps,
  SortableGroupProps as KitSortableGroupProps,
  TabsProps as KitTabsProps,
  ToggleGroupProps as KitToggleGroupProps,
} from "effect/ui/kit";

import {
  choiceIn,
  choicesIn,
  clicked,
  doorsBetween,
  inLimits,
  shownIn,
  togglesIn,
} from "#/describe-choices/index.ts";
import { describeAs, describePart, performs, sets, takes } from "#/describe-part/index.ts";
import type { AgentDoor, AgentOption, PartDescriptor } from "#/describe-part/index.ts";
import { LOWEST_ALLOWED, ONLY_ENTRY, PLACE_STEP } from "#/numbers.ts";

/** @hime5 dorvelin.selection.strings */
const Strings = Schema.Array(Schema.String);

/** @hime5 dorvelin.selection.press-reason */
const PRESSED = "trigger-press";

const withValue = (values: readonly string[], value: string): readonly string[] =>
  pipe(values, Arr.append(value), Arr.dedupe);

const withoutValue = (values: readonly string[], value: string): readonly string[] =>
  pipe(
    values,
    Arr.filter((other) => other !== value),
  );

const opened = (props: KitAccordionProps, value: string): readonly string[] => {
  if (props.multiple === true) {
    return withValue(props.value, value);
  }
  return [value];
};

const settable = <Made>(
  {
    value: held,
    multiple = false,
  }: Readonly<{
    value: readonly string[];
    multiple?: boolean | undefined;
  }>,
  { options, wanted }: Readonly<{ options: readonly AgentOption[]; wanted: readonly string[] }>,
  made: (values: readonly string[]) => Made,
): Result.Result<Made, string> => {
  if (multiple || Arr.isReadonlyArrayEmpty(wanted)) {
    return togglesIn(options, { held, wanted }, made);
  }
  if (Arr.length(wanted) > ONLY_ENTRY) {
    return Result.fail("it takes one value at most");
  }
  return choicesIn(options, { held, wanted }, made);
};

const toggled = (value: readonly string[]): KitAccordionEvents =>
  KitAccordionEvents.Toggled({ value, reason: PRESSED });

const accordionDoors = (props: KitAccordionProps, element: Element): readonly AgentDoor[] =>
  pipe(
    shownIn(element, "accordion-item"),
    Arr.filter(({ value }) => !Arr.contains(props.value, value)),
    Arr.map(({ value, label = value }) => ({
      label,
      open: { action: "open", value },
      close: { action: "set", value: props.value },
    })),
  );

/** @stability experimental */
export const Accordion = describePart(KitAccordion, {
  kind: "accordion",
  anchors: ["root"],
  face: (props, element) => ({
    value: props.value,
    options: shownIn(element, "accordion-item"),
    disabled: props.disabled,
  }),
  actions: {
    open: takes("Open one section.", Schema.String, (props, value, element) =>
      choiceIn(shownIn(element, "accordion-item"), value, () => toggled(opened(props, value))),
    ),
    close: takes("Close one section.", Schema.String, (props, value, element) =>
      choiceIn(shownIn(element, "accordion-item"), value, () =>
        toggled(withoutValue(props.value, value)),
      ),
    ),
    set: sets("Set the open sections.", Strings, (props, wanted, element) =>
      settable(props, { options: shownIn(element, "accordion-item"), wanted }, toggled),
    ),
  },
  doors: accordionDoors,
});

/** @stability experimental */
export const AccordionItem = describePart(KitAccordionItem, {
  kind: "accordion-item",
  anchors: ["trigger"],
  option: ({ value }) => value,
  face: () => ({}),
  actions: {},
});

/** @hime5 dorvelin.selection.checks-itself */
const CHECKS_ITSELF = sets("Check or uncheck.", Schema.Boolean, (_props, checked) =>
  KitCheckboxEvents.Toggled({ checked }),
);

const isChecked = (element: Element): boolean => element.matches("[data-checked]");

/** @hime5 dorvelin.selection.checks-in-group */
const CHECKS_IN_GROUP = performs("Check or uncheck.", Schema.Boolean, (element, checked) =>
  pipe(
    Result.fromOption(
      Option.liftPredicate(element, (box) => box instanceof HTMLElement),
      () => "this box cannot be pressed",
    ),
    Result.map((box) => {
      if (isChecked(box) !== checked) {
        box.click();
      }
      return box;
    }),
  ),
);

/** @stability experimental */
export const Checkbox = describePart(KitCheckbox, {
  kind: "checkbox",
  anchors: ["root"],
  member: ({ value }) => value,
  face: (props, element) => ({
    value: props.checked ?? isChecked(element),
    mixed: props.indeterminate,
    disabled: props.disabled,
    readOnly: props.readOnly,
    required: props.required,
  }),
  actions: {
    set: {
      ...CHECKS_ITSELF,
      request: (props, value, element) => {
        if (Predicate.isUndefined(props.checked)) {
          return CHECKS_IN_GROUP.request(props, value, element);
        }
        return CHECKS_ITSELF.request(props, value, element);
      },
    },
  },
});

const boxesIn = (
  { allValues = [] }: typeof KitCheckboxGroup.props.Type,
  element: Element,
): readonly AgentOption[] => {
  const shown = shownIn(element, "checkbox");
  return pipe(
    shown,
    Arr.map(({ value }) => value),
    Arr.union(allValues),
    Arr.map((value) => ({
      value,
      disabled: pipe(
        shown,
        Arr.some((box) => box.value === value && box.disabled === true),
      ),
    })),
  );
};

/** @stability experimental */
export const CheckboxGroup = describePart(KitCheckboxGroup, {
  kind: "checkbox-group",
  anchors: ["root"],
  face: (props, element) => ({
    value: props.value,
    options: boxesIn(props, element),
    disabled: props.disabled,
  }),
  actions: {
    set: sets("Set the checked values.", Strings, (props, wanted, element) =>
      togglesIn(boxesIn(props, element), { held: props.value, wanted }, (value) =>
        KitCheckboxGroupEvents.Updated({ value }),
      ),
    ),
  },
});

/** @hime5 dorvelin.selection.radio-descriptor */
const RADIO: PartDescriptor<KitRadioGroupProps, KitRadioGroupEvents> = {
  kind: "radio-group",
  anchors: ["root"],
  items: ["radio"],
  face: (props) => ({
    value: props.value,
    options: props.items,
    disabled: props.disabled,
    readOnly: props.readOnly,
    required: props.required,
  }),
  actions: {
    set: sets("Pick one option.", Schema.String, (props, value) =>
      choiceIn(props.items, value, (picked) => KitRadioGroupEvents.Picked({ value: picked })),
    ),
  },
};

/** @stability experimental */
export const RadioGroup = describePart(KitRadioGroup, RADIO);

/** @stability experimental */
export const makeRadioGroup: typeof KitmakeRadioGroup = (options) =>
  describeAs(KitmakeRadioGroup(options), RADIO);

/** @hime5 dorvelin.selection.toggle-group-descriptor */
const TOGGLE_GROUP: PartDescriptor<KitToggleGroupProps, KitToggleGroupEvents> = {
  kind: "toggle-group",
  anchors: ["root"],
  items: ["item"],
  face: (props) => ({ value: props.value, options: props.items, disabled: props.disabled }),
  actions: {
    set: sets("Set the pressed items.", Strings, (props, wanted) =>
      settable(props, { options: props.items, wanted }, (value) =>
        KitToggleGroupEvents.Toggled({ value }),
      ),
    ),
  },
};

/** @stability experimental */
export const ToggleGroup = describePart(KitToggleGroup, TOGGLE_GROUP);

/** @stability experimental */
export const makeToggleGroup: typeof KitmakeToggleGroup = (options) =>
  describeAs(KitmakeToggleGroup(options), TOGGLE_GROUP);

/** @hime5 dorvelin.selection.tabs-descriptor */
const TABS: PartDescriptor<KitTabsProps, KitTabsEvents> = {
  kind: "tabs",
  anchors: ["root"],
  items: ["tab"],
  face: (props) => ({ value: props.value, options: props.tabs }),
  actions: {
    set: sets("Show one tab.", Schema.String, (props, value) =>
      choiceIn(props.tabs, value, (selected) =>
        KitTabsEvents.Selected({ value: selected, activationDirection: "none" }),
      ),
    ),
  },
  doors: (props, element) =>
    doorsBetween(element, "tab", {
      shown: props.value,
      closed: pipe(
        props.tabs,
        Arr.filter((tab) => tab.disabled !== true && tab.value !== props.value),
        Arr.map(({ value }) => value),
      ),
    }),
};

/** @stability experimental */
export const Tabs = describePart(KitTabs, TABS);

/** @stability experimental */
export const makeTabs: typeof KitmakeTabs = (options) => describeAs(KitmakeTabs(options), TABS);

/** @stability experimental */
export const SortableList = describePart(KitSortableList, {
  kind: "sortable-list",
  anchors: ["list"],
  items: ["item"],
  face: (props) => ({
    value: props.items,
    options: pipe(
      props.items,
      Arr.map((value) => ({ value })),
    ),
    disabled: props.disabled,
  }),
  actions: {
    move: takes(
      "Move the item at one position to another, counted from 0.",
      Schema.Struct({ from: Schema.Int, to: Schema.Int }),
      ({ items }, move) =>
        pipe(
          inLimits([move.from, move.to], {
            min: LOWEST_ALLOWED,
            max: Arr.length(items) - PLACE_STEP,
          }),
          Result.map(() => KitSortableListEvents.Reordered(move)),
        ),
    ),
  },
});

/** @hime5 dorvelin.selection.group-move */
const GroupMove = Schema.Struct({ id: Schema.String, list: Schema.String, index: Schema.Int });

type RowList = KitSortableGroupProps["lists"][number];

const listOf = (lists: readonly RowList[], wanted: string): Result.Result<RowList, string> =>
  pipe(
    lists,
    Arr.findFirst(({ id }) => id === wanted),
    Result.fromOption(() => `no list ${wanted}`),
  );

const holderOf = (lists: readonly RowList[], id: string): Result.Result<RowList, string> =>
  pipe(
    lists,
    Arr.findFirst(({ items }) => pipe(items, Arr.contains(id))),
    Result.fromOption(() => `no item ${id}`),
  );

const placeIn = (
  { id: list, items }: RowList,
  { id, index }: typeof GroupMove.Type,
): Result.Result<{ readonly list: string; readonly index: number }, string> => {
  const others = withoutValue(items, id);
  return pipe(
    inLimits(index, { min: LOWEST_ALLOWED, max: Arr.length(others) }),
    Result.map((place) => ({ list, index: place })),
  );
};

/** @stability experimental */
export const SortableGroup = describePart(KitSortableGroup, {
  kind: "sortable-group",
  anchors: ["root"],
  items: ["item"],
  face: (props) => ({
    value: props.lists,
    options: pipe(
      props.lists,
      Arr.flatMap(({ id, items }) =>
        pipe(
          items,
          Arr.map((value) => ({ value, group: id })),
        ),
      ),
    ),
    disabled: props.disabled,
  }),
  actions: {
    move: takes(
      "Move an item to a place in a list, counted from 0.",
      GroupMove,
      ({ lists }, move) => {
        const placed = pipe(
          listOf(lists, move.list),
          Result.flatMap((list) => placeIn(list, move)),
        );
        return pipe(
          Result.all({ from: holderOf(lists, move.id), to: placed }),
          Result.map(({ from, to }) =>
            KitSortableGroupEvents.Moved({
              id: move.id,
              from: { list: from.id, index: from.items.indexOf(move.id) },
              to,
            }),
          ),
        );
      },
    ),
  },
});

/** @stability experimental */
export const Toolbar = describePart(KitToolbar, {
  kind: "toolbar",
  anchors: ["root"],
  items: ["button", "link"],
  face: (props) => ({ options: props.items, disabled: props.disabled }),
  actions: {
    press: performs("Press one item.", Schema.String, (element, value) =>
      clicked(element, "button", value),
    ),
  },
});
