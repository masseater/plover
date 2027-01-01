import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, pipe } from "effect";
import { expect } from "vite-plus/test";

import { placedSteps } from "./stepper.ts";

/** @hime5 dorvelin.stepper.test.steps */
const STEPS = [
  { value: "cart", label: "Cart", done: true },
  { value: "gift", label: "Gift", optional: true },
  { value: "address", label: "Address" },
  { value: "pay", label: "Pay" },
];

/** @hime5 dorvelin.stepper.test.rows */
const ROWS = [
  { linear: true, reachable: ["cart", "gift", "address"] },
  { linear: false, reachable: ["cart", "gift", "address", "pay"] },
];

layer(Layer.empty)("placed steps", (it) => {
  it.effect.each(ROWS)("reaches $reachable when linear is $linear", ({ linear, reachable }) =>
    Effect.sync(() => {
      const reached = pipe(
        placedSteps({ steps: STEPS, value: "cart", linear }),
        Arr.filter((step) => step.reachable),
        Arr.map(({ value }) => value),
      );

      expect(reached).toStrictEqual(reachable);
    }),
  );
});
