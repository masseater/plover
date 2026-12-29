import {
  Array as Arr,
  DateTime,
  Number as Num,
  Option,
  Predicate,
  Result,
  Schema,
  Struct,
  pipe,
} from "effect";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import {
  RangeCalendar as KitRangeCalendar,
  RangeCalendarProps as KitRangeCalendarProps,
} from "effect/ui/kit";

import { DayText, dayText } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";
import { ONE } from "#/numbers.ts";

import { gridOf, openDay, showsMonth } from "./calendar.ts";
import { LimitFields, dayIn, instantOf, lengthBetween, daysOf } from "./days.ts";

/**
 * @hime5 dorvelin.calendar.range-props
 * @stability experimental
 */
export const RangeCalendarProps = Schema.Struct({
  ...pipe(KitRangeCalendarProps.fields, Struct.omit(["value"])),
  ...LimitFields,
  value: Schema.NullOr(Schema.Struct({ start: Schema.DateTimeUtc, end: Schema.DateTimeUtc })),
});

/** @stability experimental */
export type RangeProps = typeof RangeCalendarProps.Type;

/**
 * @hime5 dorvelin.calendar.range-events
 * @stability experimental
 */
export const RangeCalendarEvents = UiSchema.TaggedEnum({
  Picked: { start: Schema.DateTimeUtc, end: Schema.DateTimeUtc },
  RequestedMonth: { month: Schema.DateTimeUtc },
});

/** @stability experimental */
export const rangeCalendarEvents = (): typeof RangeCalendarEvents => RangeCalendarEvents;

type Event = typeof RangeCalendarEvents.Type;

/**
 * @hime5 dorvelin.calendar.day-range
 * @internal
 */
export interface DayRange {
  readonly start: DateTime.Utc;
  readonly end: DateTime.Utc;
}

const rangeIn = ({ value, timeZone }: Pick<RangeProps, "value" | "timeZone">): DayRange | null =>
  pipe(
    Option.fromNullOr(value),
    Option.map(({ start, end }) => ({
      start: dayIn(start, timeZone),
      end: dayIn(end, timeZone),
    })),
    Option.getOrNull,
  );

const fits = (
  { minDays = ONE, maxDays = Number.POSITIVE_INFINITY }: Pick<RangeProps, "minDays" | "maxDays">,
  count: number,
): boolean => Num.between(count, { minimum: minDays, maximum: maxDays });

/** @internal */
export const checkedRange = (
  props: RangeProps,
  { start, end }: DayRange,
): Result.Result<DayRange, string> => {
  const { minDays = ONE, maxDays = Number.POSITIVE_INFINITY, timeZone } = props;
  if (DateTime.isGreaterThan(start, end)) {
    return Result.fail("the first day is after the last");
  }
  if (!fits(props, lengthBetween(start, end))) {
    return Result.fail(`pick a range of ${minDays} to ${maxDays} days`);
  }
  return Result.succeed({ start: instantOf(start, timeZone), end: instantOf(end, timeZone) });
};

/**
 * @hime5 dorvelin.calendar.range-headless
 * @internal
 */
export const RangeCalendarHeadless = Html.component({
  name: "DorvelinRangeCalendar",
  props: RangeCalendarProps,
  model: Schema.Null,
  message: RangeCalendarEvents,
  events: RangeCalendarEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Picked: (step, range) =>
      Result.match(checkedRange(step.props, range), {
        onFailure: () => step.model,
        onSuccess: (picked) => step.emit(RangeCalendarEvents.Picked(picked)),
      }),
    RequestedMonth: (step, { month }) =>
      step.emit(
        RangeCalendarEvents.RequestedMonth({ month: instantOf(month, step.props.timeZone) }),
      ),
  },
  parts: (part) => {
    const { props } = part;
    const { isUnavailable = Predicate.isNever } = props;
    return part.child(KitRangeCalendar, {
      props: { ...gridOf(props), value: rangeIn(props) },
      onEmit: {
        Picked: (range) => RangeCalendarEvents.Picked(range),
        RequestedMonth: ({ month }) => RangeCalendarEvents.RequestedMonth({ month }),
      },
      parts: (calendar) => {
        const isOutOfReach = (day: DateTime.Utc): boolean =>
          pipe(
            Option.fromNullOr(calendar.anchor),
            Option.exists((anchor) => !fits(props, lengthBetween(anchor, day))),
          );
        return {
          ...calendar,
          months: pipe(
            calendar.months,
            Arr.map((month) =>
              Struct.assign(
                month,
                daysOf(month, props.fixedWeeks, (day) => isUnavailable(day) || isOutOfReach(day)),
              ),
            ),
          ),
        };
      },
    });
  },
});

/**
 * @hime5 dorvelin.calendar.range-text
 * @internal
 */
export const RangeText = Schema.Struct({ start: DayText, end: DayText });

/** @internal */
export const wantedRange = (
  props: RangeProps,
  { start, end }: typeof RangeText.Type,
): Result.Result<DayRange, string> =>
  pipe(
    Result.all({ start: openDay(props, start), end: openDay(props, end) }),
    Result.flatMap((range) => checkedRange(props, range)),
  );

/** @internal */
export const rangeText = (
  props: Pick<RangeProps, "value" | "timeZone">,
): { readonly start: string | null; readonly end: string | null } | null =>
  pipe(
    Option.fromNullOr(rangeIn(props)),
    Option.map(({ start, end }) => ({ start: dayText(start), end: dayText(end) })),
    Option.getOrNull,
  );

/** @internal */
export const shownRange = (props: Pick<RangeProps, "value" | "timeZone" | "locale">): string =>
  pipe(
    Option.fromNullOr(rangeIn(props)),
    Option.map(({ start, end }) =>
      new Intl.DateTimeFormat(
        pipe(Option.fromUndefinedOr(props.locale), Option.map(String), Option.getOrUndefined),
        { dateStyle: "medium", timeZone: "UTC" },
      ).formatRange(DateTime.toDate(start), DateTime.toDate(end)),
    ),
    Option.getOrElse(() => ""),
  );

/** @stability experimental */
export const RangeCalendar = describePart(RangeCalendarHeadless, {
  kind: "range-calendar",
  anchors: ["root"],
  face: (props) => ({
    value: rangeText(props),
    disabled: props.disabled,
    readOnly: props.readOnly,
  }),
  actions: {
    set: sets("Pick the first and the last day.", RangeText, (props: RangeProps, wanted) =>
      pipe(
        wantedRange(props, wanted),
        Result.map((range): Event => RangeCalendarEvents.Picked(range)),
      ),
    ),
    month: showsMonth((month) => RangeCalendarEvents.RequestedMonth({ month })),
  },
});
