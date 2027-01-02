import { layer } from "@effect/vitest";
import { Array as Arr, Effect, Layer, pipe } from "effect";
import { expect } from "vite-plus/test";

import {
  selectAllValue,
  allState,
  chosenIn,
  clickedIn,
  pickedFrom,
  withinLimit,
} from "./pick-many.ts";

/** @hime5 dorvelin.pick-many.test.pickable */
const PICKABLE = [
  { value: "a", label: "A" },
  { value: "b", label: "B", disabled: true },
  { value: "c", label: "C" },
];

/** @hime5 dorvelin.pick-many.test.states */
const STATES = [
  { value: [], state: "none", next: ["a", "c"] },
  { value: ["a"], state: "some", next: ["a", "c"] },
  { value: ["a", "c"], state: "all", next: [] },
];

layer(Layer.empty)("picking many", (it) => {
  it.effect.each(STATES)("selects all when $state are picked", ({ value, state, next }) =>
    Effect.sync(() => {
      const pool = { items: PICKABLE, value, multiple: true };

      expect([allState(pool), pickedFrom(pool, [selectAllValue()])]).toStrictEqual([state, next]);
    }),
  );

  it.effect("closes the rest of the list at the limit", () =>
    Effect.sync(() => {
      const closed = pipe(
        withinLimit(PICKABLE, { value: ["a"], max: 1 }),
        Arr.filter(({ disabled }) => disabled === true),
        Arr.map(({ value }) => value),
      );

      expect(closed).toStrictEqual(["b", "c"]);
    }),
  );

  it.effect("tells the agent why values cannot be picked", () =>
    Effect.sync(() => {
      const pool = { items: PICKABLE, value: [], multiple: true, max: 1 };

      expect(chosenIn(pool, ["a", "c"])).toMatchObject({ _tag: "Failure" });
      expect(chosenIn(pool, ["b"])).toMatchObject({ _tag: "Failure" });
      expect(chosenIn(pool, "c")).toMatchObject({ _tag: "Success", success: ["c"] });

      const held = { ...pool, value: ["b"], max: 2 };

      expect(chosenIn(held, ["b", "c"])).toMatchObject({ _tag: "Success", success: ["b", "c"] });
    }),
  );

  it.effect("keeps a disabled value where only clicks change the list", () =>
    Effect.sync(() => {
      const pool = { items: PICKABLE, value: ["a", "b"], multiple: true };

      expect(clickedIn(pool, ["a"])).toMatchObject({ _tag: "Failure" });
      expect(clickedIn(pool, ["b", "c"])).toMatchObject({ _tag: "Success", success: ["b", "c"] });
      expect(clickedIn({ ...pool, value: "b", multiple: false }, "a")).toMatchObject({
        _tag: "Success",
        success: "a",
      });
    }),
  );
});
