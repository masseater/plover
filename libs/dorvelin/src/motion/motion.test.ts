import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, Schema, pipe } from "effect";
import { expect } from "vite-plus/test";

import {
  bandedWithin,
  boundedInertiaAt,
  fractionIn,
  inertiaAt,
  inertiaSeconds,
  interpolated,
  mix,
  restingPlace,
  rubberBanded,
  settleSeconds,
  snapped,
  springAt,
  springEasing,
} from "./index.ts";

/** @hime5 dorvelin.motion.test.near */
const NEAR = { digits: 6, loose: 1, start: 0 };

const within = (minimum: number, maximum: number): Schema.Codec<number> =>
  Schema.Finite.check(Schema.isBetween({ minimum, maximum }));

/** @hime5 dorvelin.motion.test.bounds */
const BOUNDS = { low: 0, lowest: 1, high: 1000, higher: 1001, highest: 5000 };

/** @hime5 dorvelin.motion.test.positive */
const Positive = within(BOUNDS.lowest, BOUNDS.high);

/** @hime5 dorvelin.motion.test.share */
const Share = within(BOUNDS.low, BOUNDS.lowest);

/** @hime5 dorvelin.motion.test.far */
const Far = within(BOUNDS.higher, BOUNDS.highest);

/** @hime5 dorvelin.motion.test.stops */
const STOPS = [
  { at: 0, value: 0 },
  { at: 10, value: 100 },
  { at: 20, value: 50 },
] as const;

/** @hime5 dorvelin.motion.test.springs */
const SPRINGS = [
  { stiffness: 170, damping: 26 },
  { stiffness: 300, damping: 10 },
  { stiffness: 100, damping: 60 },
] as const;

/** @hime5 dorvelin.motion.test.travel */
const TRAVEL = { from: 0, to: 100, velocity: 0 };

/** @hime5 dorvelin.motion.test.walls */
const WALLS = { min: 0, max: 100 };

/** @hime5 dorvelin.motion.test.places */
const PLACES = [
  { at: -5, value: 0 },
  { at: 5, value: 50 },
  { at: 15, value: 75 },
  { at: 99, value: 50 },
];

/** @hime5 dorvelin.motion.test.snaps */
const SNAPS = [
  { value: 7, step: 5, from: 0, to: 5 },
  { value: 8, step: 5, from: 0, to: 10 },
  { value: 8, step: 5, from: 1, to: 6 },
  { value: 8, step: 0, from: 0, to: 8 },
];

layer(Layer.empty)("motion", (it) => {
  it.prop("undoes a mix with a fraction", [Positive, Far, Share], ([from, to, amount]) => {
    expect(fractionIn(mix(from, to, amount), from, to)).toBeCloseTo(amount, NEAR.digits);
  });

  it.prop("never stretches past its room", [Positive, Positive], ([over, room]) => {
    const stretch = rubberBanded(over, room);

    expect([stretch > NEAR.start, stretch < room]).toStrictEqual([true, true]);
  });

  it.prop("leaves a value inside its bounds alone", [Positive, Far], ([value, high]) => {
    expect(bandedWithin(value, { low: 0, high, room: 50 })).toBe(value);
  });

  it.prop("comes to rest where the throw ends", [Positive, Positive], ([from, velocity]) => {
    const thrown = { from, velocity };
    const { value } = inertiaAt(thrown, inertiaSeconds(thrown));

    expect(Math.abs(value - restingPlace(thrown))).toBeLessThanOrEqual(BOUNDS.lowest);
  });

  it.prop("brings a throw back inside the walls", [Far], ([velocity]) => {
    const { value } = boundedInertiaAt({ from: 50, velocity }, WALLS, BOUNDS.highest);

    expect(value).toBeCloseTo(WALLS.max, NEAR.loose);
  });

  it.prop("brings back a throw that starts outside the walls", [Far, Positive], ([from, slow]) => {
    const { value } = boundedInertiaAt({ from, velocity: -slow }, WALLS, BOUNDS.highest);

    expect(value).toBeCloseTo(WALLS.max, NEAR.loose);
  });
});

layer(Layer.empty)("springs and stops", (it) => {
  it.effect.each(SPRINGS)("settles a spring of stiffness $stiffness", (spring) =>
    Effect.sync(() => {
      const seconds = settleSeconds(spring);
      const { easing } = springEasing(spring);

      expect(springAt(spring, TRAVEL, NEAR.start).value).toBeCloseTo(TRAVEL.from, NEAR.digits);
      expect(springAt(spring, TRAVEL, seconds).value).toBeCloseTo(TRAVEL.to, NEAR.loose);
      expect(easing).toMatch(/^linear\(0.*1\)$/u);
    }),
  );

  it.effect("reads values between stops", () =>
    Effect.sync(() => {
      const read = pipe(
        PLACES,
        Arr.map(({ at }) => ({ at, value: interpolated(STOPS, at) })),
      );

      expect(read).toStrictEqual(PLACES);
    }),
  );

  it.effect.each(SNAPS)("snaps $value to $to", ({ value, step, from, to }) =>
    Effect.sync(() => {
      expect(snapped(value, step, from)).toBe(to);
    }),
  );
});
