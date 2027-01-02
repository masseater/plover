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

/** @hime5 dorvelin.resizable.test.loose */
const LOOSE = [
  { value: "list", max: 60 },
  { value: "detail", min: 15, collapsible: true },
  { value: "log", collapsible: true },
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

/** @hime5 dorvelin.resizable.test.between */
const BETWEEN = [
  { value: "a" },
  { value: "b", min: 20, collapsible: true },
  { value: "c", min: 15 },
];

/** @hime5 dorvelin.resizable.test.middle */
const MIDDLE = [
  { folded: 85, open: 65 },
  { folded: 0, open: 20 },
  { folded: 15, open: 15 },
];

/** @hime5 dorvelin.resizable.test.narrow */
const NARROW = [{ value: "a", min: 20, collapsible: true, collapsedSize: 5 }, { value: "b" }];

/** @hime5 dorvelin.resizable.test.folds */
const FOLDS = [
  { size: -5, fits: false },
  { size: 2, fits: false },
  { size: 5, fits: true },
  { size: 12, fits: false },
  { size: 20, fits: true },
];

/** @hime5 dorvelin.resizable.test.whole */
const WHOLE = { size: 100, digits: 1, none: 0 };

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

layer(Layer.empty)("resizable panels that fold", (it) => {
  it.effect("opens a panel in the middle with room from the side that has it", () =>
    Effect.sync(() => {
      const folded = pipe(
        MIDDLE,
        Arr.map((panel) => panel.folded),
      );
      const open = pipe(
        MIDDLE,
        Arr.map((panel) => panel.open),
      );

      expect(foldToggled(BETWEEN, folded, { value: "b", before: folded })).toStrictEqual(
        Option.some(open),
      );
    }),
  );

  it.effect("takes a folded panel only at its folded size", () =>
    Effect.sync(() => {
      const judged = pipe(
        FOLDS,
        Arr.map(({ size }) => ({ size, fits: areSizes(NARROW, [size, WHOLE.size - size]) })),
      );

      expect(judged).toStrictEqual(FOLDS);
    }),
  );
});

/** @hime5 dorvelin.resizable.test.foldable-beside-free */
const FOLDABLE_BESIDE_FREE = [
  { value: "a", min: 20, collapsible: true, collapsedSize: 6.6666 },
  { value: "b" },
];

/** @hime5 dorvelin.resizable.test.foldable-beside-fixed */
const FOLDABLE_BESIDE_FIXED = [
  { value: "a", min: 20, collapsible: true },
  { value: "b", min: 15 },
  { value: "c", min: 15 },
];

/** @hime5 dorvelin.resizable.test.whole-thousandths */
const THOUSANDTHS = 1000;

/** @hime5 dorvelin.resizable.test.thousandths */
const Thousandths = Schema.Int.check(Schema.isBetween({ minimum: 20_000, maximum: 70_000 }));

const toggled = (sizes: readonly number[]): Option.Option<readonly number[]> =>
  foldToggled(FOLDABLE_BESIDE_FREE, sizes, { value: "a", before: [] });

layer(Layer.empty)("resizable panels at any width a drag stores", (it) => {
  it.prop("fold and open again", [Thousandths], ([thousandths]) => {
    const width = thousandths / THOUSANDTHS;
    const folded = toggled([width, WHOLE.size - width]);
    const opened = pipe(folded, Option.flatMap(toggled));

    expect(Option.isSome(opened)).toBe(true);
  });

  it.prop("open with the room of two panels", [Thousandths], ([thousandths]) => {
    const width = thousandths / THOUSANDTHS;
    const sizes = [WHOLE.none, width, WHOLE.size - width];
    const opened = foldToggled(FOLDABLE_BESIDE_FIXED, sizes, { value: "a", before: [] });

    expect(Option.isSome(opened)).toBe(true);
  });
});

/** @hime5 dorvelin.resizable.test.panel-name */
const PanelName = Schema.Literals(["list", "detail", "log"]);

/** @hime5 dorvelin.resizable.test.moves */
const Moves = Schema.Array(Schema.Tuple([PanelName, Handle, Pull]));

layer(Layer.empty)("resizable panels without a smallest size", (it) => {
  it.prop("keeps every panel within its limits after any pulls and toggles", [Moves], ([steps]) => {
    const visited = pipe(
      steps,
      Arr.scan(SIZES, (sizes: readonly number[], [value, handle, by]): readonly number[] => {
        const pulled = resized(LOOSE, sizes, { handle, by });
        return pipe(
          foldToggled(LOOSE, pulled, { value, before: [] }),
          Option.getOrElse(() => pulled),
        );
      }),
    );

    expect(
      pipe(
        visited,
        Arr.filter((sizes) => !areSizes(LOOSE, sizes)),
      ),
    ).toStrictEqual([]);
  });

  it.effect("opens a folded panel that has no smallest size", () =>
    Effect.sync(() => {
      const panels = [{ value: "a", collapsible: true }, { value: "b" }];
      const folded = [WHOLE.none, WHOLE.size];
      const half = WHOLE.size / panels.length;

      expect(foldToggled(panels, folded, { value: "a", before: [] })).toStrictEqual(
        Option.some([half, half]),
      );
    }),
  );
});
