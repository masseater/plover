import { layer } from "@effect/vitest";
import { Option, DateTime, Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { rangeText, shownRange } from "./range-calendar.ts";

/** @hime5 dorvelin.calendar.range-test.zone */
const ZONE = "Asia/Tokyo";

layer(Layer.empty)("range calendar", (it) => {
  it.effect("writes the days that the grid marks, in the time zone of the app", () =>
    Effect.sync(() => {
      const value = {
        start: DateTime.makeUnsafe("2026-04-30T15:00:00Z"),
        end: DateTime.makeUnsafe("2026-05-02T15:00:00Z"),
      };
      const shown = shownRange({ value, timeZone: ZONE, locale: "en-GB" });

      expect([shown, Option.getOrNull(rangeText({ value, timeZone: ZONE }))]).toStrictEqual([
        "1\u2009–\u20093 May 2026",
        { start: "2026-05-01", end: "2026-05-03" },
      ]);
    }),
  );
});
