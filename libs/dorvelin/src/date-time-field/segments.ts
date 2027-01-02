import {
  Array as Arr,
  Boolean as Bool,
  DateTime,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  Struct,
  pipe,
} from "effect";

import { NO_AMOUNT, ONLY_ENTRY, ORIGIN, PLACE_STEP } from "#/numbers.ts";

/**
 * @hime5 dorvelin.date-time-field.reach
 * @internal
 */
export interface Reach {
  readonly minimum: number;
  readonly maximum: number;
  readonly page: number;
  readonly width: number;
}

/** @hime5 dorvelin.date-time-field.reaches */
const REACH = {
  year: { minimum: 1, maximum: 9999, page: 5, width: 4 },
  month: { minimum: 1, maximum: 12, page: 3, width: 2 },
  day: { minimum: 1, maximum: 31, page: 7, width: 2 },
  hour: { minimum: 0, maximum: 23, page: 2, width: 2 },
  minute: { minimum: 0, maximum: 59, page: 15, width: 2 },
  second: { minimum: 0, maximum: 59, page: 15, width: 2 },
} satisfies Readonly<Record<string, Reach>>;

/** @hime5 dorvelin.date-time-field.segments.units */
const UNITS = Struct.keys(REACH);

/**
 * @internal
 */
export const Unit = Schema.Literals(UNITS);

/** @internal */
export type TimeUnit = typeof Unit.Type;

/**
 * @hime5 dorvelin.date-time-field.draft
 * @internal
 */
export const Draft = Schema.Record(Schema.String, Schema.Finite);

/** @internal */
export type Drafted = typeof Draft.Type;

/**
 * @stability experimental
 * @hime5 dorvelin.date-time-field.segments.granularity
 */
export const Granularity = Schema.Literals(
  pipe(REACH, Struct.omit(["year", "month"]), Struct.keys),
);

/**
 * @hime5 dorvelin.date-time-field.clock-fields
 * @internal
 */
export const ClockFields = {
  granularity: Schema.optional(Granularity),
  hourCycle: Schema.optional(Schema.Literals(["h12", "h23"])),
  locale: Schema.optional(Schema.String),
  timeZone: Schema.optional(Schema.String),
};

/** @hime5 dorvelin.date-time-field.clock-schema */
const Clock = Schema.Struct(ClockFields);

/** @internal */
export type ClockOptions = typeof Clock.Type;

const shownUnits = ({ granularity = "minute" }: ClockOptions): readonly TimeUnit[] => {
  const last = pipe(
    Arr.findFirstIndex(UNITS, (unit) => unit === granularity),
    Option.getOrElse(() => Arr.length(UNITS)),
  );
  return pipe(UNITS, Arr.take(last + PLACE_STEP));
};

/**
 * @hime5 dorvelin.date-time-field.segment
 * @stability experimental
 */
export type DateTimeSegment =
  | { readonly kind: "literal"; readonly text: string }
  | { readonly kind: "period" }
  | {
      readonly kind: "unit";
      readonly unit: typeof Unit.Type;
    };

/** @hime5 dorvelin.date-time-field.two-digits */
const TWO_DIGITS = "2-digit";

const formatOf = (options: ClockOptions): Intl.DateTimeFormatOptions => {
  const shown = shownUnits(options);
  const wanted = (unit: TimeUnit): "2-digit" | undefined =>
    Bool.match(pipe(shown, Arr.contains(unit)), {
      onFalse: () => Option.getOrUndefined(Option.none<"2-digit">()),
      onTrue: () => TWO_DIGITS,
    });
  const format = {
    year: "numeric",
    month: wanted("month"),
    day: wanted("day"),
    hour: wanted("hour"),
    minute: wanted("minute"),
    second: wanted("second"),
    hourCycle: options.hourCycle,
  } as const;
  return pipe(format, Rec.filter(Predicate.isNotUndefined));
};

/** @internal */
export const segmentsOf = (options: ClockOptions): readonly DateTimeSegment[] =>
  pipe(
    new Intl.DateTimeFormat(options.locale, formatOf(options)).formatToParts(NO_AMOUNT),
    Arr.map(({ type, value }): DateTimeSegment => {
      if (type === "dayPeriod") {
        return { kind: "period" };
      }
      if (Schema.is(Unit)(type)) {
        return { kind: "unit", unit: type };
      }
      return { kind: "literal", text: value };
    }),
  );

/** @hime5 dorvelin.date-time-field.noon */
const NOON = 12;

/** @hime5 dorvelin.date-time-field.base */
const BASE = 10;

/** @internal */
export const isTwelveHour = (options: ClockOptions): boolean =>
  pipe(
    segmentsOf(options),
    Arr.some(({ kind }) => kind === "period"),
  );

/** @internal */
export const reachOf = (unit: TimeUnit, twelve: boolean): Reach => {
  if (unit === "hour" && twelve) {
    return { ...REACH.hour, minimum: 1, maximum: NOON };
  }
  return REACH[unit];
};

const spokenHour = (hour: number): number => {
  const shown = hour % NOON;
  if (shown === ORIGIN) {
    return NOON;
  }
  return shown;
};

/** @internal */
export const digitsOf = (
  draft: Drafted,
  unit: TimeUnit,
  twelve: boolean,
): Option.Option<number> => {
  const held = Rec.get(draft, unit);
  if (unit === "hour" && twelve) {
    return pipe(held, Option.map(spokenHour));
  }
  return held;
};

/** @internal */
export const isAfternoon = (draft: Drafted): Option.Option<boolean> =>
  pipe(
    Rec.get(draft, "hour"),
    Option.map((hour) => hour >= NOON),
  );

/** @internal */
export const withPeriod = (draft: Drafted, afternoon: boolean): Drafted => {
  const hour = pipe(
    Rec.get(draft, "hour"),
    Option.getOrElse(() => NO_AMOUNT),
  );
  return Rec.set(draft, "hour", (hour % NOON) + NOON * Number(afternoon));
};

/** @internal */
export const withDigits = (
  draft: Drafted,
  { unit, twelve }: Readonly<{ unit: TimeUnit; twelve: boolean }>,
  digits: number,
): Drafted => {
  if (unit === "hour" && twelve) {
    const afternoon = pipe(
      isAfternoon(draft),
      Option.getOrElse(() => false),
    );
    return withPeriod(Rec.set(draft, unit, digits % NOON), afternoon);
  }
  return Rec.set(draft, unit, digits);
};

/** @internal */
export const stepped = (reach: Reach, held: Option.Option<number>, by: number): number =>
  pipe(
    held,
    Option.match({
      onNone: () =>
        Bool.match(by > ORIGIN, { onFalse: () => reach.maximum, onTrue: () => reach.minimum }),
      onSome: (digits) => {
        const count = reach.maximum - reach.minimum + PLACE_STEP;
        const place = Num.remainder(digits - reach.minimum + by, count);
        return Num.remainder(place + count, count) + reach.minimum;
      },
    }),
  );

/**
 * @hime5 dorvelin.date-time-field.typed-digits
 * @internal
 */
export interface TypedDigits {
  readonly digits: number;
  readonly isDone: boolean;
}

/** @internal */
export const typedDigits = (
  { maximum, width }: Reach,
  text: string,
): Option.Option<TypedDigits> => {
  const written = pipe(text, Str.replaceAll(/\D/gu, ""));
  if (Str.isEmpty(written)) {
    return Option.none();
  }
  const whole = Number(pipe(written, Str.takeRight(width)));
  const digits = Bool.match(whole > maximum, {
    onFalse: () => whole,
    onTrue: () => Number(pipe(written, Str.takeRight(ONLY_ENTRY))),
  });
  return Option.some({ digits, isDone: digits * BASE > maximum });
};

/** @internal */
export const digitText = (held: Option.Option<number>, { width }: Reach): string =>
  pipe(
    held,
    Option.map((digits) => pipe(String(digits), Str.padStart(width, "0"))),
    Option.getOrElse(() => ""),
  );

/** @internal */
export const digitHint = ({ width }: Reach): string => Str.repeat(width)("-");

/** @hime5 dorvelin.date-time-field.greenwich */
const GREENWICH = DateTime.zoneMakeOffset(NO_AMOUNT);

/** @internal */
export const zoneOf = (timeZone: string | undefined): DateTime.TimeZone =>
  pipe(
    Option.fromUndefinedOr(timeZone),
    Option.flatMap(DateTime.zoneMakeNamed),
    Option.getOrElse(() => GREENWICH),
  );

/** @internal */
export const draftOf = (date: DateTime.Utc | null, zone: DateTime.TimeZone): Drafted =>
  pipe(
    Option.fromNullOr(date),
    Option.map((given) => given.pipe(DateTime.setZone(zone), DateTime.toParts)),
    Option.map((parts) => pipe(parts, Struct.pick(UNITS))),
    Option.getOrElse((): Drafted => ({})),
  );

/** @hime5 dorvelin.date-time-field.midnight */
const MIDNIGHT = { hour: 0, minute: 0, second: 0 };

/** @internal */
export const isWhole = (draft: Drafted, options: ClockOptions): boolean =>
  pipe(
    shownUnits(options),
    Arr.every((unit) => Rec.has(draft, unit)),
  );

/** @internal */
export const isEmptied = (draft: Drafted, options: ClockOptions): boolean =>
  !pipe(
    shownUnits(options),
    Arr.some((unit) => Rec.has(draft, unit)),
  );

/** @hime5 dorvelin.date-time-field.parts-schema */
const Parts = Schema.Struct({
  year: Schema.Finite,
  month: Schema.Finite,
  day: Schema.Finite,
  hour: Schema.Finite,
  minute: Schema.Finite,
  second: Schema.Finite,
});

/** @internal */
export const dateOf = (draft: Drafted, timeZone: DateTime.TimeZone): Option.Option<DateTime.Utc> =>
  pipe(
    { ...MIDNIGHT, ...draft },
    Schema.decodeUnknownOption(Parts),
    Option.flatMap((parts) =>
      pipe(
        DateTime.makeZoned(parts, { timeZone, adjustForTimeZone: true }),
        Option.filter((date) => {
          const { year, month, day } = DateTime.toParts(date);
          return year === parts.year && month === parts.month && day === parts.day;
        }),
      ),
    ),
    Option.map(DateTime.toUtc),
  );
