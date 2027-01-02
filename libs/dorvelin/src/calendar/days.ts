import { Array as Arr, DateTime, Option, Predicate, Schema, pipe } from "effect";
import { View } from "effect/ui";

import type { Keyed } from "#/keyed-item.ts";
import { ORIGIN, PLACE_STEP, SINGLE_UNIT, START_INDEX } from "#/numbers.ts";

/** @hime5 dorvelin.calendar.week */
const WEEK = 7;

/** @hime5 dorvelin.calendar.full-month-weeks */
const FULL_WEEKS = 6;

/**
 * @hime5 dorvelin.calendar.day-test
 * @stability experimental
 */
export type DayTest = (day: DateTime.Utc) => boolean;

/** @hime5 dorvelin.calendar.day-test-schema */
const DayTestSchema = Schema.declare((value: unknown): value is DayTest =>
  Predicate.isFunction(value),
);

/**
 * @hime5 dorvelin.calendar.limit-fields
 * @internal
 */
export const LimitFields = {
  isUnavailable: Schema.optional(DayTestSchema),
  minDays: Schema.optional(Schema.Finite),
  maxDays: Schema.optional(Schema.Finite),
  fixedWeeks: Schema.optional(Schema.Boolean),
  timeZone: Schema.optional(Schema.String),
};

/** @internal */
export const dayIn = (date: DateTime.DateTime, timeZone: string | undefined): DateTime.Utc =>
  pipe(
    Option.fromUndefinedOr(timeZone),
    Option.flatMap((zone) => DateTime.setZoneNamed(date, zone)),
    Option.getOrElse(() => date),
    DateTime.removeTime,
  );

/** @internal */
export const instantOf = (day: DateTime.Utc, timeZone: string | undefined): DateTime.Utc =>
  pipe(
    Option.fromUndefinedOr(timeZone),
    Option.flatMap((zone) =>
      DateTime.makeZoned(DateTime.toPartsUtc(day), { timeZone: zone, adjustForTimeZone: true }),
    ),
    Option.map(DateTime.toUtc),
    Option.getOrElse(() => day),
  );

/** @internal */
export const holdsDay = (days: readonly DateTime.Utc[], day: DateTime.Utc): boolean =>
  pipe(
    days,
    Arr.some((other) => DateTime.Equivalence(other, day)),
  );

/** @internal */
export const daysFrom = (start: DateTime.Utc, count: number): readonly DateTime.Utc[] =>
  pipe(
    Arr.range(START_INDEX, count - PLACE_STEP),
    Arr.map((days) => DateTime.add(start, { days })),
  );

/** @hime5 dorvelin.calendar.day-millis */
const DAY_MILLIS = 86_400_000;

/** @internal */
export const lengthBetween = (first: DateTime.Utc, second: DateTime.Utc): number =>
  Math.round(Math.abs(first.epochMilliseconds - second.epochMilliseconds) / DAY_MILLIS) +
  PLACE_STEP;

/** @internal */
export const shiftedDay = (
  date: DateTime.DateTime | undefined,
  timeZone: string | undefined,
): Option.Option<DateTime.Utc> =>
  pipe(
    Option.fromUndefinedOr(date),
    Option.map((given) => dayIn(given, timeZone)),
  );

/**
 * @hime5 dorvelin.calendar.grid-dates
 * @internal
 */
export interface GridDates {
  readonly month: DateTime.DateTime;
  readonly today: DateTime.DateTime;
  readonly min?: DateTime.DateTime | undefined;
  readonly max?: DateTime.DateTime | undefined;
  readonly timeZone?: string | undefined;
}

/** @internal */
export const gridDates = ({
  month,
  today,
  min,
  max,
  timeZone,
}: GridDates): {
  readonly month: DateTime.Utc;
  readonly today: DateTime.Utc;
  readonly min: DateTime.Utc | undefined;
  readonly max: DateTime.Utc | undefined;
} => ({
  month: dayIn(month, timeZone),
  today: dayIn(today, timeZone),
  min: Option.getOrUndefined(shiftedDay(min, timeZone)),
  max: Option.getOrUndefined(shiftedDay(max, timeZone)),
});

/** @internal */
export const outOfBounds = (
  day: DateTime.Utc,
  { min, max, timeZone }: Partial<GridDates>,
): boolean => {
  const low = shiftedDay(min, timeZone);
  const high = shiftedDay(max, timeZone);
  return (
    pipe(
      low,
      Option.exists((first) => DateTime.isLessThan(day, first)),
    ) ||
    pipe(
      high,
      Option.exists((last) => DateTime.isGreaterThan(day, last)),
    )
  );
};

/** @internal */
export const weeksShown = (
  weeks: readonly (readonly DateTime.Utc[])[],
  fixed: boolean,
): readonly (readonly DateTime.Utc[])[] => {
  const missing = Number(fixed) * (FULL_WEEKS - Arr.length(weeks));
  return pipe(
    Arr.last(weeks),
    Option.flatMap(Arr.last),
    Option.filter(() => missing > ORIGIN),
    Option.match({
      onNone: () => weeks,
      onSome: (last) => {
        const days = daysFrom(DateTime.add(last, { days: SINGLE_UNIT }), missing * WEEK);
        return [...weeks, ...pipe(days, Arr.chunksOf(WEEK))];
      },
    }),
  );
};

/** @internal */
export interface DayOptions<Element> {
  readonly element: Element;
  readonly date: DateTime.DateTime;
  readonly unavailable?: boolean | undefined;
}

/**
 * @hime5 dorvelin.calendar.day-part
 * @internal
 */
export interface DayPart {
  <Element extends Keyed<"button">>(options: DayOptions<Element>): ReturnType<Element["attr"]>;
  readonly "~R"?: (held: never) => never;
}

/**
 * @hime5 dorvelin.calendar.month-days
 * @internal
 */
export interface MonthDays {
  readonly weeks: readonly (readonly DateTime.Utc[])[];
  readonly day: DayPart;
}

/** @internal */
export const daysOf = (
  { weeks, day }: MonthDays,
  fixedWeeks: boolean | undefined,
  isBlocked: (date: DateTime.Utc) => boolean,
): MonthDays => ({
  weeks: weeksShown(weeks, fixedWeeks === true),
  day: View.wrapPart(
    day,
    <Element extends Keyed<"button">>({
      element,
      date,
      unavailable = false,
    }: DayOptions<Element>): ReturnType<Element["attr"]> =>
      day({ element, date, unavailable: unavailable || isBlocked(DateTime.removeTime(date)) }),
  ),
});
