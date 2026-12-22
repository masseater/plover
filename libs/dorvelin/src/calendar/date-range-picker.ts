import { Boolean as Bool, DateTime, Option, Result, Schema, Struct, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Popover as KitPopover, PopoverProps as KitPopoverProps } from "effect/ui/kit";

import { behavior } from "#/behaviors/behavior.ts";
import { locksOf, openDoor, opens } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import { ONE } from "#/numbers.ts";

import {
  RangeCalendarHeadless,
  RangeCalendarProps,
  RangeText,
  rangeText,
  wantedRange,
} from "./range-calendar.ts";

/**
 * @hime5 dorvelin.calendar.picker-props
 * @stability experimental
 */
export const DateRangePickerProps = Schema.Struct({
  ...RangeCalendarProps.fields,
  ...pipe(KitPopoverProps.fields, Struct.pick(["open", "side", "align", "sideOffset"])),
  name: Schema.optional(Schema.String),
  form: Schema.optional(Schema.String),
  required: Schema.optional(Schema.Boolean),
});

type Props = typeof DateRangePickerProps.Type;

/**
 * @hime5 dorvelin.calendar.picker-events
 * @stability experimental
 */
export const DateRangePickerEvents = UiSchema.TaggedEnum({
  Picked: { start: Schema.DateTimeUtc, end: Schema.DateTimeUtc },
  Cleared: {},
  RequestedMonth: { month: Schema.DateTimeUtc },
  RequestedOpen: {},
  RequestedClose: {},
});

/** @stability experimental */
export const dateRangePickerEvents = (): typeof DateRangePickerEvents => DateRangePickerEvents;

type Event = typeof DateRangePickerEvents.Type;

/** @hime5 dorvelin.calendar.picker-message */
const PickerMessage = UiSchema.TaggedEnum({
  Heard: { event: DateRangePickerEvents },
  PickedRange: { start: Schema.DateTimeUtc, end: Schema.DateTimeUtc },
  Passed: {},
});

/** @hime5 dorvelin.calendar.focus-grid */
const FocusGrid = behavior<never>()("DorvelinFocusGrid", {}, ({ node, after }) => {
  after(ONE, () => {
    const day = node.querySelector("[role=grid] [tabindex='0']");
    if (day instanceof HTMLElement) {
      day.focus();
    }
  });
});

const shownRange = ({ value, locale, timeZone = "UTC" }: Props): string =>
  pipe(
    Option.fromNullOr(value),
    Option.map(({ start, end }) =>
      new Intl.DateTimeFormat(
        pipe(Option.fromUndefinedOr(locale), Option.map(String), Option.getOrUndefined),
        {
          dateStyle: "medium",
          timeZone,
        },
      ).formatRange(DateTime.toDate(start), DateTime.toDate(end)),
    ),
    Option.getOrElse(() => ""),
  );

type End = keyof NonNullable<ReturnType<typeof rangeText>>;

const asked = (event: Event): typeof PickerMessage.Type => PickerMessage.Heard({ event });

/** @hime5 dorvelin.calendar.picker-headless */
const Headless = Html.component({
  name: "DateRangePicker",
  props: DateRangePickerProps,
  model: Schema.Null,
  message: PickerMessage,
  events: DateRangePickerEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Heard: (step, { event }) => step.emit(event),
    PickedRange: (step, range) =>
      step.emit(DateRangePickerEvents.Picked(range), DateRangePickerEvents.RequestedClose()),
    Passed: (step) => step.model,
  },
  parts: (part) => {
    const { open, side, align, sideOffset, name, form, ...calendar } = part.props;
    const days = rangeText(part.props) ?? { start: "", end: "" };
    const popupPart = part.part("div", (element) =>
      Bool.match(open, {
        onFalse: () => element,
        onTrue: () => element.onMount(FocusGrid({})),
      }),
    );
    return part.child(KitPopover, {
      props: { open, side, align, sideOffset, initialFocus: false },
      onEmit: {
        RequestedOpen: () => asked(DateRangePickerEvents.RequestedOpen()),
        RequestedClose: () => asked(DateRangePickerEvents.RequestedClose()),
        Settled: () => PickerMessage.Passed(),
      },
      parts: (popover) =>
        part.child(RangeCalendarHeadless, {
          props: calendar,
          onEmit: {
            Picked: (range) => PickerMessage.PickedRange(range),
            RequestedMonth: ({ month }) => asked(DateRangePickerEvents.RequestedMonth({ month })),
          },
          parts: (range) => ({
            ...range,
            trigger: View.wrapPart(
              popover.trigger,
              <Element extends View.PartTarget<"button">>(
                element: Element,
              ): ReturnType<typeof popover.trigger<Element>> =>
                popover.trigger({ element, disabled: calendar.disabled }),
            ),
            portal: popover.portal,
            positioner: popover.positioner,
            popup: View.wrapPart(
              popover.popup,
              <Element extends View.PartTarget<"div">>(
                element: Element,
              ): ReturnType<Element["attr"]> => popover.popup(popupPart(element)),
            ),
            field: part.part("input", (element, end: End) =>
              element.attrs({ type: "hidden", name, form, value: days[end] ?? "" }),
            ),
            text: shownRange(part.props),
            open,
          }),
        }),
    });
  },
});

/** @stability experimental */
export const DateRangePicker = describePart(Headless, {
  kind: "date-range-picker",
  anchors: ["trigger"],
  face: (props) => ({ ...locksOf(props), value: rangeText(props), open: props.open }),
  actions: {
    set: sets(
      "Pick the first and the last day, or null to empty it.",
      Schema.NullOr(RangeText),
      (props: Props, wanted): Result.Result<Event, string> =>
        pipe(
          Option.fromNullOr(wanted),
          Option.match({
            onNone: () => Result.succeed(DateRangePickerEvents.Cleared()),
            onSome: (days) =>
              pipe(
                wantedRange(props, days),
                Result.map((range) => DateRangePickerEvents.Picked(range)),
              ),
          }),
        ),
    ),
    open: opens(
      () => DateRangePickerEvents.RequestedOpen(),
      () => DateRangePickerEvents.RequestedClose(),
    ),
  },
  doors: openDoor,
});
