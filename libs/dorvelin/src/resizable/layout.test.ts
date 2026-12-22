import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Number as Num, Option, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import { areSizes, foldToggled, handleRange, resized } from "./layout.ts";

/** @hime5 dorvelin.resizable.test.panels */
const PANELS = [
  { value: "list", min: 20, collapsible: true },
  { value: "detail", min: 10 },
  { value: "log", min: 5, max: 60 },
];

/** @hime5 dorvelin.resizable.test.sizes */
const SIZES = pipe(
  [{ size: 30 }, { size: 50 }, { size: 20 }],
  Arr.map(({ size }) => size),
);

/** @hime5 dorvelin.resizable.test.pull */
const Pull = Schema.Finite.check(Schema.isBetween({ minimum: -100, maximum: 100 }));

/** @hime5 dorvelin.resizable.test.handle */
const Handle = Schema.Int.check(Schema.isBetween({ minimum: 0, maximum: 1 }));

/** @hime5 dorvelin.resizable.test.whole */
const WHOLE = { size: 100, digits: 1 };

layer(Layer.empty)("resizable layout", (it) => {
  it.prop("keeps every panel within its limits", [Handle, Pull], ([handle, by]) => {
    const sizes = resized(PANELS, SIZES, { handle, by });

    expect(areSizes(PANELS, sizes)).toBe(true);
    expect(Num.sumAll(sizes)).toBeCloseTo(WHOLE.size, WHOLE.digits);
  });

  it.effect("folds a panel and opens it again at its last size", () =>
    Effect.sync(() => {
      const folded = foldToggled(PANELS, SIZES, { value: "list", before: SIZES });
      const [size] = pipe(
        folded,
        Option.getOrElse(() => SIZES),
      );
      const opened = pipe(
        folded,
        Option.flatMap((sizes) => foldToggled(PANELS, sizes, { value: "list", before: SIZES })),
      );

      expect([{ size }, opened]).toStrictEqual([{ size: 0 }, Option.some(SIZES)]);
    }),
  );

  it.effect("tells a screen reader how far a handle goes", () =>
    Effect.sync(() => {
      expect(handleRange(PANELS, SIZES, WHOLE.digits)).toMatchObject({ now: 50, min: 10, max: 65 });
    }),
  );
});
