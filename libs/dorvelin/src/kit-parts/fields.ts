import { Array as Arr, Option, Predicate, Result, Schema, pipe } from "effect";
import {
  DateField as KitDateField,
  DateFieldEvents as KitDateFieldEvents,
  DatePicker as KitDatePicker,
  DatePickerEvents as KitDatePickerEvents,
  Form as KitForm,
  NumberField as KitNumberField,
  NumberFieldEvents as KitNumberFieldEvents,
  RangeCalendar as KitRangeCalendar,
  RangeCalendarEvents as KitRangeCalendarEvents,
  TimeField as KitTimeField,
  TimeFieldEvents as KitTimeFieldEvents,
  TimeFieldProps as KitTimeFieldProps,
} from "effect/ui/kit";

import {
  DayText,
  dayOf,
  dayOrNull,
  dayText,
  locksOf,
  opens,
  popupDoor,
} from "#/describe-choices/index.ts";
import { describePart, performs, sets, takes } from "#/describe-part/index.ts";

/** @stability experimental */
export const NumberField = describePart(KitNumberField, {
  kind: "number-field",
  anchors: ["root", "input"],
  face: (props) => ({
    ...locksOf(props),
    value: props.value,
    min: props.min,
    max: props.max,
    step: pipe(
      Option.fromUndefinedOr(props.step),
      Option.filter(Predicate.isNumber),
      Option.getOrUndefined,
    ),
  }),
  actions: {
    set: sets(
      "Set the number, or null to empty it.",
      Schema.NullOr(Schema.Finite),
      (_props, value) => KitNumberFieldEvents.Updated({ value, reason: "input-change" }),
    ),
    commit: sets(
      "Set the number and leave the field.",
      Schema.NullOr(Schema.Finite),
      (_props, value) => KitNumberFieldEvents.Committed({ value, reason: "input-blur" }),
    ),
  },
});

/** @stability experimental */
export const DateField = describePart(KitDateField, {
  kind: "date-field",
  anchors: ["input"],
  face: (props) => ({ ...locksOf(props), value: dayText(props.value) }),
  actions: {
    set: sets("Set the date, or null to empty it.", Schema.NullOr(DayText), (_props, value) =>
      dayOrNull(value, (date) => KitDateFieldEvents.Committed({ date })),
    ),
  },
});

/** @stability experimental */
export const DatePicker = describePart(KitDatePicker, {
  kind: "date-picker",
  anchors: ["input", "trigger"],
  face: (props) => ({
    ...locksOf(props),
    value: dayText(props.value),
    open: props.open,
    min: dayText(props.min) ?? "",
    max: dayText(props.max) ?? "",
  }),
  actions: {
    set: sets("Set the date, or null to empty it.", Schema.NullOr(DayText), (_props, value) =>
      dayOrNull(value, (date) => KitDatePickerEvents.Picked({ date })),
    ),
    open: opens(
      () => KitDatePickerEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitDatePickerEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
  doors: ({ open }) =>
    pipe(
      popupDoor({ open }),
      Arr.map(({ label }) => ({
        label,
        open: { action: "open", value: true },
        close: { action: "open", value: false },
      })),
    ),
});

/** @stability experimental */
export const TimeField = describePart(KitTimeField, {
  kind: "time-field",
  anchors: ["input"],
  face: (props) => ({ ...locksOf(props), value: props.value }),
  actions: {
    set: sets(
      "Set the time, or null to empty it.",
      KitTimeFieldProps.fields.value,
      (_props, time) => KitTimeFieldEvents.Committed({ time }),
    ),
  },
});

/** @stability experimental */
export const RangeCalendar = describePart(KitRangeCalendar, {
  kind: "range-calendar",
  anchors: ["root"],
  face: (props) => ({
    value: pipe(
      Option.fromNullOr(props.value),
      Option.map(({ start, end }) => ({ start: dayText(start), end: dayText(end) })),
      Option.getOrNull,
    ),
    disabled: props.disabled,
    readOnly: props.readOnly,
  }),
  actions: {
    set: sets(
      "Pick the first and the last day.",
      Schema.Struct({ start: DayText, end: DayText }),
      (_props, { start, end }) =>
        pipe(
          Result.all({ start: dayOf(start), end: dayOf(end) }),
          Result.map((range) => KitRangeCalendarEvents.Picked(range)),
        ),
    ),
    month: takes("Show the month of a date.", DayText, (_props, value) =>
      pipe(
        dayOf(value),
        Result.map((month) => KitRangeCalendarEvents.RequestedMonth({ month })),
      ),
    ),
  },
});

/** @stability experimental */
export const Form = describePart(KitForm, {
  kind: "form",
  anchors: ["root"],
  face: () => ({}),
  actions: {
    submit: performs("Submit the form.", Schema.Unknown, (element) => {
      if (!(element instanceof HTMLFormElement)) {
        return Result.fail("the form is not a form element");
      }
      element.requestSubmit();
      return Result.succeed(element);
    }),
  },
});
