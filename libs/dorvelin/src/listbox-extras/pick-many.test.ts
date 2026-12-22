import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, pipe } from "effect";
import { expect } from "vite-plus/test";

import { selectAllValue, allState, chosenIn, pickedFrom, withinLimit } from "./index.ts";

/** @hime5 dorvelin.listbox-extras.test.items */
const ITEMS = [
  { value: "a", label: "A" },
  { value: "b", label: "B", disabled: true },
  { value: "c", label: "C" },
];

/** @hime5 dorvelin.listbox-extras.test.states */
const STATES = [
  { value: [], state: "none", next: ["a", "c"] },
  { value: ["a"], state: "some", next: ["a", "c"] },
  { value: ["a", "c"], state: "all", next: [] },
];

layer(Layer.empty)("picking many", (it) => {
  it.effect.each(STATES)("selects all when $state are picked", ({ value, state, next }) =>
    Effect.sync(() => {
      const pool = { items: ITEMS, value, multiple: true };

      expect([allState(pool), pickedFrom(pool, [selectAllValue()])]).toStrictEqual([state, next]);
    }),
  );

  it.effect("closes the rest of the list at the limit", () =>
    Effect.sync(() => {
      const closed = pipe(
        withinLimit(ITEMS, { value: ["a"], max: 1 }),
        Arr.filter(({ disabled }) => disabled === true),
        Arr.map(({ value }) => value),
      );

      expect(closed).toStrictEqual(["b", "c"]);
    }),
  );

  it.effect("tells the agent why values cannot be picked", () =>
    Effect.sync(() => {
      const pool = { items: ITEMS, value: [], multiple: true, max: 1 };

      expect(chosenIn(pool, ["a", "c"])).toMatchObject({ _tag: "Failure" });
      expect(chosenIn(pool, ["b"])).toMatchObject({ _tag: "Failure" });
      expect(chosenIn(pool, "c")).toMatchObject({ _tag: "Success", success: ["c"] });
    }),
  );
});
