import { layer } from "@effect/vitest";
import { Array as Arr, DateTime, Effect, Layer, pipe } from "effect";
import { expect } from "vite-plus/test";

import { dayIn, daysFrom, instantOf, lengthBetween, outOfBounds, weeksShown } from "./days.ts";

/** @hime5 dorvelin.calendar.test.late */
const LATE = DateTime.makeUnsafe("2026-11-26T22:30:00Z");

/** @hime5 dorvelin.calendar.test.zone */
const ZONE = "Asia/Tokyo";

/** @hime5 dorvelin.calendar.test.sizes */
const SIZES = { week: 7, weeks: 6, stay: 3 };

layer(Layer.empty)("calendar days", (it) => {
  it.effect("takes the day of the time zone and gives its midnight back", () =>
    Effect.sync(() => {
      const day = dayIn(LATE, ZONE);
      const texts = pipe([day, instantOf(day, ZONE)], Arr.map(DateTime.formatIso));

      expect(texts).toStrictEqual(["2026-11-27T00:00:00.000Z", "2026-11-26T15:00:00.000Z"]);
    }),
  );

  it.effect("fills a month up to six weeks", () =>
    Effect.sync(() => {
      const week = daysFrom(dayIn(LATE, ZONE), SIZES.week);

      expect(weeksShown([week], true)).toHaveLength(SIZES.weeks);
      expect(weeksShown([week], false)).toHaveLength(Number(true));
    }),
  );

  it.effect("counts both ends of a range and keeps to its bounds", () =>
    Effect.sync(() => {
      const [first = LATE, , last = LATE] = daysFrom(dayIn(LATE, ZONE), SIZES.stay);

      expect(lengthBetween(first, last)).toBe(SIZES.stay);
      expect([outOfBounds(first, { min: last }), outOfBounds(last, { min: first })]).toStrictEqual([
        true,
        false,
      ]);
    }),
  );
});
