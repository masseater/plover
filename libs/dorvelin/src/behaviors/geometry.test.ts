import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Number as Num, Option, Schema } from "effect";
import { expect } from "vite-plus/test";

import {
  connectorPath,
  dropPlace,
  editedSpan,
  gridStep,
  inViewport,
  insidePolygon,
  movedBox,
  movedInTree,
  nearestIn,
  remembered,
  resizedBox,
  settledSwipe,
  tsvOf,
  zoomedAt,
} from "./index.ts";

const within = (minimum: number, maximum: number): Schema.Codec<number> =>
  Schema.Finite.check(Schema.isBetween({ minimum, maximum }));

/** @hime5 dorvelin.behaviors.test.reach */
const REACH = {
  least: -500,
  most: 500,
  zoomOut: 0.25,
  zoomIn: 4,
  digits: 6,
  ratio: 2,
  slack: 1e-9,
};

/** @hime5 dorvelin.behaviors.test.distance */
const Distance = within(REACH.least, REACH.most);

/** @hime5 dorvelin.behaviors.test.zoom */
const Zoom = within(REACH.zoomOut, REACH.zoomIn);

/** @hime5 dorvelin.behaviors.test.board */
const BOARD = { x: 0, y: 0, width: 400, height: 200 };

/** @hime5 dorvelin.behaviors.test.card */
const CARD = { x: 20, y: 20, width: 80, height: 40 };

/** @hime5 dorvelin.behaviors.test.edges */
const EDGES = [
  "top",
  "right",
  "bottom",
  "left",
  "top-left",
  "top-right",
  "bottom-left",
  "bottom-right",
] as const;

/** @hime5 dorvelin.behaviors.test.nearest */
const NEAREST = { index: 1 };

/** @hime5 dorvelin.behaviors.test.triangle */
const TRIANGLE = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 0, y: 10 },
];

/** @hime5 dorvelin.behaviors.test.clip */
const CLIP = { start: 0.2, end: 0.5 };

/** @hime5 dorvelin.behaviors.test.pulls */
const PULLS = [
  { grip: "body", by: 0.9, to: { start: 0.7, end: 1 } },
  { grip: "start", by: 0.9, to: { start: 0.4, end: 0.5 } },
  { grip: "end", by: 0.2, to: { start: 0.2, end: 0.7 } },
] as const;

/** @hime5 dorvelin.behaviors.test.steps */
const STEPS = [
  { dx: 1, dy: 0, to: 2 },
  { dx: 0, dy: 1, to: 4 },
  { dx: 0, dy: -1, to: 1 },
];

/** @hime5 dorvelin.behaviors.test.swipes */
const SWIPES = [
  { offset: -60, velocity: 0, side: "trailing" },
  { offset: 60, velocity: 0, side: "leading" },
  { offset: -5, velocity: 0, side: "closed" },
];

/** @hime5 dorvelin.behaviors.test.fractions */
const FRACTIONS = [
  { fraction: 0.1, place: "before" },
  { fraction: 0.5, place: "inside" },
  { fraction: 0.9, place: "after" },
];

/** @hime5 dorvelin.behaviors.test.page */
interface Page {
  readonly value: string;
  readonly children?: readonly Page[] | undefined;
}

/** @hime5 dorvelin.behaviors.test.pages */
const PAGES: readonly Page[] = [{ value: "one", children: [{ value: "one-a" }] }, { value: "two" }];

layer(Layer.empty)("geometry", (it) => {
  it.prop("keeps a moved box on the board", [Distance, Distance], ([dx, dy]) => {
    const { x, y, width, height } = movedBox(CARD, { dx, dy }, { within: BOARD });

    expect([x >= BOARD.x, y >= BOARD.y]).toStrictEqual([true, true]);
    expect([x + width <= BOARD.width, y + height <= BOARD.height]).toStrictEqual([true, true]);
  });

  it.prop("keeps the far corner still while the near one is pulled", [Distance], ([dx]) => {
    const { x, width } = resizedBox(CARD, { edge: "left", dx, dy: 0 }, { within: BOARD });

    expect(x + width).toBeCloseTo(CARD.x + CARD.width, REACH.digits);
  });

  it.prop(
    "keeps a box resized in a ratio on the board",
    [Schema.Literals(EDGES), Distance, Distance],
    ([edge, dx, dy]) => {
      const { ratio, digits } = REACH;
      const resized = resizedBox(CARD, { edge, dx, dy }, { within: BOARD, ratio });
      const { x, y, width, height } = resized;
      const spare = Arr.make(x, y, BOARD.width - x - width, BOARD.height - y - height);

      expect(Arr.min(spare, Num.Order)).toBeGreaterThanOrEqual(-REACH.slack);
      expect(width / height).toBeCloseTo(ratio, digits);
    },
  );

  it.prop("keeps the point under the pointer while it zooms", [Distance, Zoom], ([x, zoom]) => {
    const camera = { x: 10, y: 20, zoom: 1 };
    const point = { x, y: x };
    const before = inViewport(camera, point);
    const after = inViewport(zoomedAt(camera, point, zoom), point);

    expect(after.x).toBeCloseTo(before.x, REACH.digits);
    expect(after.y).toBeCloseTo(before.y, REACH.digits);
  });

  it.effect.each(PULLS)("edits a span by its $grip", ({ grip, by, to }) =>
    Effect.sync(() => {
      const { start, end } = editedSpan(CLIP, { grip, by }, { shortest: 0.1 });

      expect(start).toBeCloseTo(to.start, REACH.digits);
      expect(end).toBeCloseTo(to.end, REACH.digits);
    }),
  );
});

layer(Layer.empty)("places", (it) => {
  it.effect.each(STEPS)("steps to item $to of a grid", ({ dx, dy, to }) =>
    Effect.sync(() => {
      expect(gridStep({ dx, dy }, { at: 1, count: 6, columns: 3 })).toBe(to);
    }),
  );

  it.effect("finds the nearest place in a direction", () =>
    Effect.sync(() => {
      const from = { left: 0, top: 0, width: 80, height: 40 };
      const places = [
        { ...from, left: 300 },
        { ...from, left: 120 },
        { ...from, left: -90 },
      ];

      expect(nearestIn({ dx: 1, dy: 0 }, from, places)).toStrictEqual(Option.some(NEAREST.index));
    }),
  );

  it.effect("tells inside from outside", () =>
    Effect.sync(() => {
      const near = { x: 2, y: 2 };
      const far = { x: 9, y: 9 };

      expect([insidePolygon(TRIANGLE, near), insidePolygon(TRIANGLE, far)]).toStrictEqual([
        true,
        false,
      ]);
    }),
  );
});

layer(Layer.empty)("moving rows", (it) => {
  it.effect.each(FRACTIONS)("drops $place at $fraction", ({ fraction, place }) =>
    Effect.sync(() => {
      expect(dropPlace(fraction)).toBe(place);
    }),
  );

  it.effect.each(SWIPES)("settles a swipe of $offset on $side", ({ offset, velocity, side }) =>
    Effect.sync(() => {
      const sizes = { leadingSize: 80, trailingSize: 80 };

      expect(Option.getOrElse(settledSwipe({ offset, velocity }, sizes), () => "closed")).toBe(
        side,
      );
    }),
  );

  it.effect("moves a row but never into itself", () =>
    Effect.sync(() => {
      const moved = movedInTree(PAGES, { id: "two", target: "one", place: "inside" });
      const kept = movedInTree(PAGES, { id: "one", target: "one-a", place: "inside" });

      const lost = movedInTree(PAGES, { id: "two", target: "gone", place: "after" });

      expect([moved, kept, lost]).toStrictEqual([
        [{ value: "one", children: [{ value: "one-a" }, { value: "two" }] }],
        PAGES,
        PAGES,
      ]);
    }),
  );

  it.effect("writes cells as a table and remembers what was typed", () =>
    Effect.sync(() => {
      const range = { anchor: { row: 1, column: 1 }, focus: { row: 0, column: 0 } };
      const text = tsvOf(range, ({ row, column }) => `${row}${column}`);

      expect(text).toBe("00\t01\n10\t11");
      expect(remembered(["a", "b"], "a")).toStrictEqual(["b", "a"]);
      expect(connectorPath(BOARD, CARD)).toMatch(/^M 0,0 C .* 20,20$/u);
    }),
  );
});
