import { Array as Arr, DateTime, Option, Predicate, Result, Schema, Struct, pipe } from "effect";
import { UiSchema, View } from "effect/ui";
import { Html } from "effect/ui/html";
import { Calendar as KitCalendar, CalendarProps as KitCalendarProps } from "effect/ui/kit";

import { DayText, dayOf, dayText } from "#/describe-choices/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";
import { flag, said, stateless, truth } from "#/flag.ts";
import type { Keyed } from "#/keyed-item.ts";
import { ONE } from "#/numbers.ts";

import {
  LimitFields,
  dayIn,
  gridDates,
  holdsDay,
  instantOf,
  outOfBounds,
  weeksShown,
  daysOf,
} from "./days.ts";
import type { DayOptions } from "./days.ts";

/**
 * @hime5 dorvelin.calendar.any-day
 * @internal
 */
export const AnyDay = Schema.Union([Schema.DateTimeUtc, Schema.DateTimeZoned]);

/**
 * @hime5 dorvelin.calendar.props
 * @stability experimental
 */
export const CalendarProps = Schema.Struct({
  ...pipe(KitCalendarProps.fields, Struct.omit(["value"])),
  ...LimitFields,
  value: Schema.Union([Schema.Null, AnyDay, Schema.Array(AnyDay)]),
  multiple: Schema.optional(Schema.Boolean),
});

/** @stability experimental */
export type Props = typeof CalendarProps.Type;

/**
 * @hime5 dorvelin.calendar.events
 * @stability experimental
 */
export const CalendarEvents = UiSchema.TaggedEnum({
  Picked: { date: Schema.DateTimeUtc, dates: Schema.Array(Schema.DateTimeUtc) },
  RequestedMonth: { month: Schema.DateTimeUtc },
});

/** @stability experimental */
export const calendarEvents = (): typeof CalendarEvents => CalendarEvents;

type Event = typeof CalendarEvents.Type;

/** @hime5 dorvelin.calendar.message */
const CalendarMessage = UiSchema.TaggedEnum({
  Picked: { date: Schema.DateTimeUtc },
  RequestedMonth: { month: Schema.DateTimeUtc },
});

const listOf = (value: Props["value"]): readonly DateTime.DateTime[] => {
  if (Predicate.isNull(value)) {
    return [];
  }
  if (DateTime.isDateTime(value)) {
    return [value];
  }
  return value;
};

const pickedDays = ({ value, timeZone }: Props): readonly DateTime.Utc[] =>
  pipe(
    listOf(value),
    Arr.map((date) => dayIn(date, timeZone)),
  );

const isFull = ({ multiple = false, maxDays, ...props }: Props): boolean =>
  multiple && Predicate.isNotUndefined(maxDays) && Arr.length(pickedDays(props)) >= maxDays;

const isBlocked = (props: Props, day: DateTime.Utc): boolean => {
  const { isUnavailable = (): boolean => false } = props;
  return isUnavailable(day) || (isFull(props) && !holdsDay(pickedDays(props), day));
};

const withoutDay = (
  days: readonly DateTime.Utc[],
  day: DateTime.Utc,
  least: number,
): Result.Result<readonly DateTime.Utc[], string> => {
  if (least > ONE && Arr.length(days) <= least) {
    return Result.fail(`at least ${least} days must be picked`);
  }
  return Result.succeed(
    pipe(
      days,
      Arr.filter((other) => !DateTime.Equivalence(other, day)),
    ),
  );
};

const toggled = (
  props: Props,
  day: DateTime.Utc,
): Result.Result<readonly DateTime.Utc[], string> => {
  const days = pickedDays(props);
  if (props.multiple !== true) {
    return Result.succeed([day]);
  }
  if (holdsDay(days, day)) {
    return withoutDay(days, day, props.minDays ?? ONE);
  }
  if (isFull(props)) {
    return Result.fail(`at most ${String(props.maxDays)} days can be picked`);
  }
  const added = pipe(days, Arr.append(day), Arr.sortBy(DateTime.Order));
  return Result.succeed(added);
};

const pickedEvent = (
  { timeZone }: Props,
  date: DateTime.Utc,
  days: readonly DateTime.Utc[],
): Event =>
  CalendarEvents.Picked({
    date: instantOf(date, timeZone),
    dates: pipe(
      days,
      Arr.map((day) => instantOf(day, timeZone)),
    ),
  });

/** @internal */
export type Grid = Omit<Props, "value" | "multiple">;

/** @internal */
export const gridOf = (props: Grid): Omit<KitCalendarProps, "value"> => {
  const { months, firstDayOfWeek, locale, disabled, readOnly } = props;
  return { ...gridDates(props), months, firstDayOfWeek, locale, disabled, readOnly };
};

/** @hime5 dorvelin.calendar.headless */
const Headless = Html.component({
  name: "DorvelinCalendar",
  props: CalendarProps,
  model: Schema.Null,
  message: CalendarMessage,
  events: CalendarEvents,
  restore: false,
}).make({
  init: stateless,
  update: {
    Picked: (step, { date }) =>
      Result.match(toggled(step.props, date), {
        onFailure: () => step.model,
        onSuccess: (days) => step.emit(pickedEvent(step.props, date, days)),
      }),
    RequestedMonth: (step, { month }) =>
      step.emit(CalendarEvents.RequestedMonth({ month: instantOf(month, step.props.timeZone) })),
  },
  parts: (part) => {
    const { props } = part;
    const { multiple = false } = props;
    const days = pickedDays(props);
    const dayPart = part.part("button", (element, day: DateTime.Utc) =>
      element.attr("data-selected", flag(holdsDay(days, day))),
    );
    const cellPart = part.part("td", (element, day: DateTime.Utc) =>
      element.attr("aria-selected", truth(holdsDay(days, day))),
    );
    return part.child(KitCalendar, {
      props: { ...gridOf(props), value: pipe(Arr.last(days), Option.getOrNull) },
      onEmit: {
        Picked: ({ date }) => CalendarMessage.Picked({ date }),
        RequestedMonth: ({ month }) => CalendarMessage.RequestedMonth({ month }),
      },
      parts: (calendar) => ({
        ...calendar,
        months: pipe(
          calendar.months,
          Arr.map((month) => {
            const { day } = daysOf(month, props.fixedWeeks, (date) => isBlocked(props, date));
            return Struct.assign(month, {
              weeks: weeksShown(month.weeks, props.fixedWeeks === true),
              grid: part.part(month.grid, (element) =>
                element.attr("aria-multiselectable", said(multiple)),
              ),
              cell: View.wrapPart(
                cellPart,
                <Element extends Keyed<"td">>({
                  element,
                  date,
                }: DayOptions<Element>): ReturnType<Element["attr"]> =>
                  cellPart(month.cell({ element, date }), DateTime.removeTime(date)),
              ),
              day: View.wrapPart(
                dayPart,
                <Element extends Keyed<"button">>(
                  options: DayOptions<Element>,
                ): ReturnType<Element["attr"]> =>
                  dayPart(day(options), DateTime.removeTime(options.date)),
              ),
            });
          }),
        ),
      }),
    });
  },
});

/** @internal */
export const openDay = (
  props: Pick<Props, "isUnavailable" | "min" | "max" | "timeZone">,
  text: string,
): Result.Result<DateTime.Utc, string> =>
  pipe(
    dayOf(text),
    Result.filterOrFail(
      (day) => !outOfBounds(day, props),
      () => `${text} is out of the days that can be picked`,
    ),
    Result.filterOrFail(
      (day) => !(props.isUnavailable ?? Predicate.isNever)(day),
      () => `${text} cannot be picked`,
    ),
  );

const daysWanted = (
  props: Props,
  texts: readonly string[],
): Result.Result<readonly DateTime.Utc[], string> => {
  const { minDays = ONE, maxDays = Number.POSITIVE_INFINITY, multiple = false } = props;
  const count = Arr.length(texts);
  if (!multiple && count > ONE) {
    return Result.fail("this calendar takes one day");
  }
  if (multiple && (count > maxDays || (minDays > ONE && count < minDays))) {
    return Result.fail(`pick ${minDays} to ${maxDays} days`);
  }
  return pipe(
    texts,
    Arr.map((text) => openDay(props, text)),
    Result.all,
  );
};

/** @internal */
export const showsMonth = <Made>(
  made: (month: DateTime.Utc) => Made,
): ReturnType<typeof takes<{ readonly timeZone?: string | undefined }, string, Made>> =>
  takes("Show the month of a date.", DayText, ({ timeZone }, value) =>
    pipe(
      dayOf(value),
      Result.map((day) => made(instantOf(day, timeZone))),
    ),
  );

/** @stability experimental */
export const Calendar = describePart(Headless, {
  kind: "calendar",
  anchors: ["root"],
  face: (props) => ({
    value: pipe(
      pickedDays(props),
      Arr.map((day) => dayText(day)),
    ),
    disabled: props.disabled,
    readOnly: props.readOnly,
  }),
  actions: {
    set: sets(
      'Pick the days, such as ["2026-01-31"].',
      Schema.Array(DayText),
      (props: Props, texts) =>
        pipe(
          daysWanted(props, texts),
          Result.flatMap((days) =>
            pipe(
              Arr.last(days),
              Option.map((day) => pickedEvent(props, day, days)),
              Result.fromOption(() => "pick at least one day"),
            ),
          ),
        ),
    ),
    month: showsMonth((month) => CalendarEvents.RequestedMonth({ month })),
  },
});
