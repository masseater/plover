import { Array as Arr, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { NO_AMOUNT, PLACE_STEP, START_INDEX, indices } from "#/arithmetic/index.ts";

import { keysOf } from "./keys.ts";

/** @hime5 plover.plover-act.keys.test.timeline-end */
const TIMELINE_END = 100;

/** @hime5 plover.plover-act.keys.test.movement */
const MOVEMENT = { turn: 40.5, speed: 4, high: 162, still: 7, before: 49, jump: 50, far: 90 };

const played = (read: (place: number) => number): readonly number[] =>
  pipe(indices(TIMELINE_END + PLACE_STEP), Arr.map(read));

test("a movement keeps only the moments where its speed changes, even between two frames", () => {
  const rising = played((place) => Math.min(place, MOVEMENT.turn) * MOVEMENT.speed);

  expect(keysOf([rising], TIMELINE_END)).toStrictEqual([
    { place: START_INDEX, values: [NO_AMOUNT] },
    { place: MOVEMENT.turn, values: [MOVEMENT.high] },
    { place: TIMELINE_END, values: [MOVEMENT.high] },
  ]);
});

test("a value that never changes needs no keys, and a jump keeps both of its sides", () => {
  expect({
    still: keysOf([played(() => MOVEMENT.still)], TIMELINE_END),
    jump: keysOf([played((place) => Number(place >= MOVEMENT.jump) * MOVEMENT.far)], TIMELINE_END),
  }).toStrictEqual({
    still: [],
    jump: [
      { place: START_INDEX, values: [NO_AMOUNT] },
      { place: MOVEMENT.before, values: [NO_AMOUNT] },
      { place: MOVEMENT.jump, values: [MOVEMENT.far] },
      { place: TIMELINE_END, values: [MOVEMENT.far] },
    ],
  });
});
