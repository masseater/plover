import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import { isShown, lastIndex, reachedIndex, slidePlace, thrownBy } from "./places.ts";

const whole = (minimum: number, maximum: number): Schema.Codec<number> =>
  Schema.Int.check(Schema.isBetween({ minimum, maximum }));

/** @hime5 dorvelin.carousel.test.bounds */
const BOUNDS = { one: 1, fewest: 3, most: 9, back: -20, ahead: 20 };

/** @hime5 dorvelin.carousel.test.count */
const Count = whole(BOUNDS.fewest, BOUNDS.most);

/** @hime5 dorvelin.carousel.test.shown */
const Shown = whole(BOUNDS.one, BOUNDS.fewest);

/** @hime5 dorvelin.carousel.test.index */
const Index = whole(BOUNDS.back, BOUNDS.ahead);

/** @hime5 dorvelin.carousel.test.throws */
const THROWS = [
  { slides: -0.2, velocity: 0, by: 0 },
  { slides: -0.6, velocity: 0, by: 1 },
  { slides: -0.1, velocity: -4, by: 1 },
  { slides: 0.6, velocity: 0, by: -1 },
];

layer(Layer.empty)("carousel places", (it) => {
  it.prop(
    "always shows as many slides as asked",
    [Count, Shown, Index, Schema.Boolean],
    ([count, shown, index, loop]) => {
      const track = { count, shown, loop };
      const reached = reachedIndex(track, index);
      const visible = pipe(
        Arr.makeBy(count, (slide) => slidePlace(track, reached, slide)),
        Arr.filter((place) => isShown(track, place)),
      );

      expect(visible).toHaveLength(shown);
      expect(reached).toBeLessThanOrEqual(lastIndex(track));
    },
  );

  it.effect.each(THROWS)("moves by $by after a pull of $slides", ({ by, ...pull }) =>
    Effect.sync(() => {
      expect(thrownBy({ ...pull, settled: true }, { shown: 1 }) + BOUNDS.one).toBe(by + BOUNDS.one);
    }),
  );
});
