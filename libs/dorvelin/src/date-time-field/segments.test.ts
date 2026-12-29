import { layer } from "@effect/vitest";
import { Array as Arr, DateTime, Effect, Layer, Option, pipe } from "effect";
import { expect } from "vite-plus/test";

import { dateOf, draftOf, reachOf, segmentsOf, stepped, typedDigits, zoneOf } from "./segments.ts";
import type { ClockOptions } from "./segments.ts";

/** @hime5 dorvelin.date-time-field.test.now */
const NOW = DateTime.makeUnsafe("2026-11-26T22:30:00Z");

const orderOf = (options: ClockOptions): string =>
  pipe(
    segmentsOf(options),
    Arr.flatMap((segment) => {
      if (segment.kind === "literal") {
        return [];
      }
      if (segment.kind === "unit") {
        return [segment.unit];
      }
      return [segment.kind];
    }),
    Arr.join(" "),
  );

/** @hime5 dorvelin.date-time-field.test.orders */
const ORDERS = [
  { locale: "en-GB", order: "day month year hour minute" },
  { locale: "en-US", order: "month day year hour minute period" },
  { locale: "ja-JP", order: "year month day hour minute" },
];

/** @hime5 dorvelin.date-time-field.test.typed */
const TYPED = [
  { unit: "month", text: "1", digits: 1, isDone: false },
  { unit: "month", text: "4", digits: 4, isDone: true },
  { unit: "month", text: "19", digits: 9, isDone: true },
  { unit: "hour", text: "23", digits: 23, isDone: true },
] as const;

layer(Layer.empty)("date time segments", (it) => {
  it.effect.each(ORDERS)("orders the segments as $locale does", ({ locale, order }) =>
    Effect.sync(() => {
      expect(orderOf({ locale })).toBe(order);
    }),
  );

  it.effect("drops the clock when only a day is asked for", () =>
    Effect.sync(() => {
      expect(orderOf({ locale: "en-GB", granularity: "day" })).toBe("day month year");
    }),
  );

  it.effect.each(TYPED)("types $text into $unit", ({ unit, text, digits, isDone }) =>
    Effect.sync(() => {
      const typed = typedDigits(reachOf(unit, false), text);

      expect(typed).toStrictEqual(Option.some({ digits, isDone }));
    }),
  );

  it.effect("turns past the last digit", () =>
    Effect.sync(() => {
      const last = { hour: 23, by: 1, first: 0 };

      expect(stepped(reachOf("hour", false), Option.some(last.hour), last.by)).toBe(last.first);
    }),
  );
});

layer(Layer.empty)("date time zones", (it) => {
  it.effect("reads and writes the time of another zone", () =>
    Effect.sync(() => {
      const zone = zoneOf({ value: NOW, timeZone: "Asia/Tokyo" });
      const draft = draftOf(NOW, zone);

      expect(draft).toMatchObject({ day: 27, hour: 7, minute: 30 });
      expect(pipe(dateOf(draft, zone), Option.map(DateTime.formatIso))).toStrictEqual(
        Option.some("2026-11-26T22:30:00.000Z"),
      );
      expect(dateOf({ year: 2026, month: 2, day: 31 }, zone)).toStrictEqual(Option.none());
      expect(dateOf({ year: 2026, month: 0, day: 5 }, zone)).toStrictEqual(Option.none());
    }),
  );

  it.effect("stays in the zone of the value when the app names none", () =>
    Effect.sync(() => {
      const value = DateTime.makeZonedUnsafe(NOW, { timeZone: "Asia/Tokyo" });
      const zone = zoneOf({ value });
      const draft = { ...draftOf(value, zone), minute: 31 };

      expect(pipe(dateOf(draft, zone), Option.map(DateTime.formatIso))).toStrictEqual(
        Option.some("2026-11-26T22:31:00.000Z"),
      );
    }),
  );
});
