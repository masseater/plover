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

import { ONE, ZERO } from "#/numbers.ts";

/**
 * @hime5 dorvelin.date-time-field.unit
 * @internal
 */
export const Unit = Schema.Enum({
  year: "year",
  month: "month",
  day: "day",
  hour: "hour",
  minute: "minute",
  second: "second",
} as const);

/** @internal */
export type TimeUnit = typeof Unit.Type;

/**
 * @hime5 dorvelin.date-time-field.draft
 * @internal
 */
export const Draft = Schema.Record(Schema.String, Schema.Finite);

/** @internal */
export type Drafted = typeof Draft.Type;

/** @stability experimental */
export const Granularity = Schema.Literals([
  Unit.enums.day,
  Unit.enums.hour,
  Unit.enums.minute,
  Unit.enums.second,
]);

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

const UNITS = Rec.values(Unit.enums);

const shownUnits = ({ granularity = "minute" }: ClockOptions): readonly TimeUnit[] => {
  const last = pipe(
    Arr.findFirstIndex(UNITS, (unit) => unit === granularity),
    Option.getOrElse(() => Arr.length(UNITS)),
  );
  return pipe(UNITS, Arr.take(last + ONE));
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
    month: wanted(Unit.enums.month),
    day: wanted(Unit.enums.day),
    hour: wanted(Unit.enums.hour),
    minute: wanted(Unit.enums.minute),
    second: wanted(Unit.enums.second),
    hourCycle: options.hourCycle,
  } as const;
  return pipe(format, Rec.filter(Predicate.isNotUndefined));
};

/** @internal */
export const segmentsOf = (options: ClockOptions): readonly DateTimeSegment[] =>
  pipe(
    new Intl.DateTimeFormat(options.locale, formatOf(options)).formatToParts(ZERO),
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
const REACH: Readonly<Record<TimeUnit, Reach>> = {
  year: { minimum: 1, maximum: 9999, page: 5, width: 4 },
  month: { minimum: 1, maximum: 12, page: 3, width: 2 },
  day: { minimum: 1, maximum: 31, page: 7, width: 2 },
  hour: { minimum: 0, maximum: 23, page: 2, width: 2 },
  minute: { minimum: 0, maximum: 59, page: 15, width: 2 },
  second: { minimum: 0, maximum: 59, page: 15, width: 2 },
};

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
  if (unit === Unit.enums.hour && twelve) {
    return { ...REACH.hour, minimum: 1, maximum: NOON };
  }
  return REACH[unit];
};

const spokenHour = (hour: number): number => {
  const shown = hour % NOON;
  if (shown === ZERO) {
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
  if (unit === Unit.enums.hour && twelve) {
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
    Option.getOrElse(() => ZERO),
  );
  return Rec.set(draft, "hour", (hour % NOON) + NOON * Number(afternoon));
};

/** @internal */
export const withDigits = (
  draft: Drafted,
  { unit, twelve }: Readonly<{ unit: TimeUnit; twelve: boolean }>,
  digits: number,
): Drafted => {
  if (unit === Unit.enums.hour && twelve) {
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
        Bool.match(by > ZERO, { onFalse: () => reach.maximum, onTrue: () => reach.minimum }),
      onSome: (digits) => {
        const count = reach.maximum - reach.minimum + ONE;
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
    onTrue: () => Number(pipe(written, Str.takeRight(ONE))),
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

const placed = (date: DateTime.DateTime, timeZone: string | undefined): DateTime.DateTime =>
  pipe(
    Option.fromUndefinedOr(timeZone),
    Option.flatMap((zone) => DateTime.setZoneNamed(date, zone)),
    Option.getOrElse(() => date),
  );

/** @internal */
export const draftOf = (date: DateTime.DateTime | null, options: ClockOptions): Drafted =>
  pipe(
    Option.fromNullOr(date),
    Option.map((given) => DateTime.toParts(placed(given, options.timeZone))),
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
export const dateOf = (
  draft: Drafted,
  { timeZone = "UTC" }: ClockOptions,
): Option.Option<DateTime.Utc> =>
  pipe(
    { ...MIDNIGHT, ...draft },
    Schema.decodeUnknownOption(Parts),
    Option.flatMap((parts) =>
      pipe(
        DateTime.makeZoned(parts, { timeZone, adjustForTimeZone: true }),
        Option.filter((date) => DateTime.toParts(date).day === parts.day),
      ),
    ),
    Option.map(DateTime.toUtc),
  );
