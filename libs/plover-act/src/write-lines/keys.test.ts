import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { NONE, ONE, indices } from "#/arithmetic/index.ts";

import { keysOf } from "./keys.ts";

/** @hime5 plover.plover-act.keys.test.last */
const LAST = 100;

/** @hime5 plover.plover-act.keys.test.movement */
const MOVEMENT = { turn: 40.5, speed: 4, high: 162, still: 7, before: 49, jump: 50, far: 90 };

const played = (read: (place: number) => number): readonly number[] =>
  pipe(indices(LAST + ONE), Arr.map(read));

test("a movement keeps only the moments where its speed changes, even between two frames", () => {
  const rising = played((place) => Math.min(place, MOVEMENT.turn) * MOVEMENT.speed);

  expect(keysOf([rising], LAST)).toStrictEqual([
    { place: NONE, values: [NONE] },
    { place: MOVEMENT.turn, values: [MOVEMENT.high] },
    { place: LAST, values: [MOVEMENT.high] },
  ]);
});

test("a value that never changes needs no keys, and a jump keeps both of its sides", () => {
  expect({
    still: keysOf([played(() => MOVEMENT.still)], LAST),
    jump: keysOf([played((place) => Number(place >= MOVEMENT.jump) * MOVEMENT.far)], LAST),
  }).toStrictEqual({
    still: [],
    jump: [
      { place: NONE, values: [NONE] },
      { place: MOVEMENT.before, values: [NONE] },
      { place: MOVEMENT.jump, values: [MOVEMENT.far] },
      { place: LAST, values: [MOVEMENT.far] },
    ],
  });
});
