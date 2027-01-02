import { DateTime, Boolean as Bool, Option, Predicate, Result, Schema, pipe } from "effect";
import type {
  DatePickerProps as KitDatePickerProps,
  NumberFieldProps as KitNumberFieldProps,
} from "effect/ui/kit";
import {
  DateField as KitDateField,
  DateFieldEvents as KitDateFieldEvents,
  DatePicker as KitDatePicker,
  DatePickerEvents as KitDatePickerEvents,
  Form as KitForm,
  NumberField as KitNumberField,
  NumberFieldEvents as KitNumberFieldEvents,
  TimeField as KitTimeField,
  TimeFieldEvents as KitTimeFieldEvents,
  TimeFieldProps as KitTimeFieldProps,
} from "effect/ui/kit";

import {
  DayText,
  dayOrNull,
  dayText,
  inLimits,
  locksOf,
  opens,
  openDoor,
} from "#/describe-choices/index.ts";
import { describePart, performs, sets } from "#/describe-part/index.ts";

const reachable = (
  { min, max, allowOutOfRange = false }: KitNumberFieldProps,
  value: number | null,
): Result.Result<number | null, string> =>
  Bool.match(allowOutOfRange, {
    onFalse: () => inLimits(value, { min, max }),
    onTrue: () => Result.succeed(value),
  });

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
      (props, wanted) =>
        pipe(
          reachable(props, wanted),
          Result.map((value) => KitNumberFieldEvents.Updated({ value, reason: "input-change" })),
        ),
    ),
    commit: sets(
      "Set the number and leave the field.",
      Schema.NullOr(Schema.Finite),
      (props, wanted) =>
        pipe(
          reachable(props, wanted),
          Result.map((value) => KitNumberFieldEvents.Committed({ value, reason: "input-blur" })),
        ),
    ),
  },
});

/** @stability experimental */
export const DateField = describePart(KitDateField, {
  kind: "date-field",
  anchors: ["input"],
  face: (props) => ({ ...locksOf(props), value: Option.getOrNull(dayText(props.value)) }),
  actions: {
    set: sets("Set the date, or null to empty it.", Schema.NullOr(DayText), (_props, value) =>
      dayOrNull(value, (date) => KitDateFieldEvents.Committed({ date })),
    ),
  },
});

const isInReach = ({ min, max }: KitDatePickerProps, date: DateTime.Utc | null): boolean =>
  pipe(
    Option.fromNullOr(date),
    Option.map(DateTime.formatIsoDate),
    Option.match({
      onNone: () => true,
      onSome: (day) =>
        day >= Option.getOrElse(dayText(min), () => day) &&
        day <= Option.getOrElse(dayText(max), () => day),
    }),
  );

/** @stability experimental */
export const DatePicker = describePart(KitDatePicker, {
  kind: "date-picker",
  anchors: ["input", "trigger"],
  face: (props) => ({
    ...locksOf(props),
    value: Option.getOrNull(dayText(props.value)),
    open: props.open,
    min: Option.getOrElse(dayText(props.min), () => ""),
    max: Option.getOrElse(dayText(props.max), () => ""),
  }),
  actions: {
    set: sets("Set the date, or null to empty it.", Schema.NullOr(DayText), (props, value) =>
      pipe(
        dayOrNull(value, (date) => date),
        Result.filterOrFail(
          (date) => isInReach(props, date),
          () => "the date is out of the range that can be set",
        ),
        Result.map((date) => KitDatePickerEvents.Picked({ date })),
      ),
    ),
    open: opens(
      () => KitDatePickerEvents.RequestedOpen({ reason: "trigger-press" }),
      () => KitDatePickerEvents.RequestedClose({ reason: "escape-key" }),
    ),
  },
  doors: openDoor,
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
