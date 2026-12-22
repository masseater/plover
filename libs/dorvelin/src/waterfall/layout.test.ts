import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Number as Num, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import { barFor, spanTree, ticksIn, wholeWindow } from "./layout.ts";

/** @hime5 dorvelin.waterfall.test.spans */
const SPANS = [
  { id: "a", label: "request", start: 0, end: 100 },
  { id: "b", label: "query", start: 10, end: 60, parent: "a" },
  { id: "c", label: "stray", start: 90, end: 140, parent: "gone" },
];

/** @hime5 dorvelin.waterfall.test.length */
const Length = Schema.Finite.check(Schema.isBetween({ minimum: 0.01, maximum: 100_000 }));

/** @hime5 dorvelin.waterfall.test.most */
const MOST = { ticks: 5 };

layer(Layer.empty)("waterfall layout", (it) => {
  it.effect("puts spans under their parents and strays at the top", () =>
    Effect.sync(() => {
      expect(spanTree(SPANS)).toStrictEqual([
        { value: "a", label: "request", children: [{ value: "b", label: "query", children: [] }] },
        { value: "c", label: "stray", children: [] },
      ]);
      expect(wholeWindow(SPANS)).toStrictEqual({ start: 0, end: 140 });
    }),
  );

  it.effect("cuts a bar at the edge of the window", () =>
    Effect.sync(() => {
      expect(barFor(SPANS, { start: 50, end: 100 }, "b")).toMatchObject({ left: 0, cut: true });
    }),
  );

  it.prop("draws few round ticks inside the window", [Length, Length], ([start, length]) => {
    const shown = { start, end: start + length };
    const ticks = ticksIn(shown, MOST.ticks);
    const outside = pipe(
      ticks,
      Arr.filter((tick) => !pipe(tick, Num.between({ minimum: shown.start, maximum: shown.end }))),
    );

    expect(Arr.length(ticks)).toBeLessThanOrEqual(MOST.ticks + Number(true));
    expect(outside).toStrictEqual([]);
  });
});
