import { layer } from "@effect/vitest";
import { DateTime, Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { rangeText, shownRange } from "./range-calendar.ts";

const inTokyo = (time: string): DateTime.Zoned =>
  DateTime.makeZonedUnsafe(time, { timeZone: "Asia/Tokyo", adjustForTimeZone: true });

layer(Layer.empty)("range calendar", (it) => {
  it.effect("writes the days that the grid marks, in the zone of the value", () =>
    Effect.sync(() => {
      const value = { start: inTokyo("2026-05-01T00:00"), end: inTokyo("2026-05-03T00:00") };
      const shown = shownRange({ value, locale: "en-GB" });

      expect([shown, rangeText({ value })]).toStrictEqual([
        "1\u2009–\u20093 May 2026",
        { start: "2026-05-01", end: "2026-05-03" },
      ]);
    }),
  );
});
