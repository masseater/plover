import { layer } from "@effect/vitest";
import { Effect, Layer, Predicate, Record as Rec, Result } from "effect";
import { expect } from "vite-plus/test";

import { reachable } from "./reachable.ts";

/** @hime5 dorvelin.test.slider.from */
const FROM = { low: 10, high: 40 };

/** @hime5 dorvelin.test.slider.price */
const PRICE = { value: Rec.values(FROM), min: 0, max: 100, step: 5, minStepsBetweenValues: 2 };

/** @hime5 dorvelin.test.slider.volume */
const VOLUME = { value: 0.4, min: 0, max: 1, step: 0.1 };

/** @hime5 dorvelin.test.slider.moves */
const MOVES = [
  { shape: PRICE, wanted: { low: 20, high: 30 }, moves: true },
  { shape: PRICE, wanted: { low: 20, high: 25 }, moves: false },
  { shape: PRICE, wanted: { low: 30, high: 20 }, moves: false },
  { shape: PRICE, wanted: { low: 20, high: 31 }, moves: false },
  { shape: PRICE, wanted: { low: 20, high: 105 }, moves: false },
  { shape: PRICE, wanted: { low: 20 }, moves: false },
  { shape: PRICE, wanted: 20, moves: false },
  { shape: VOLUME, wanted: 0.7, moves: true },
  { shape: VOLUME, wanted: 0.75, moves: false },
  { shape: { value: 20 }, wanted: { low: 20 }, moves: false },
  { shape: { value: 20 }, wanted: 100, moves: true },
];

const valueOf = (wanted: number | Readonly<Record<string, number>>): number | readonly number[] => {
  if (Predicate.isNumber(wanted)) {
    return wanted;
  }
  return Rec.values(wanted);
};

layer(Layer.empty)("reachable", (it) => {
  it.effect.each(MOVES)("$shape.value to $wanted: $moves", ({ shape, wanted, moves }) =>
    Effect.sync(() => {
      const reached = reachable(shape, valueOf(wanted));

      expect(Result.isSuccess(reached)).toBe(moves);
    }),
  );
});
