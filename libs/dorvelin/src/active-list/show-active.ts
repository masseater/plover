import { Effect, Schema } from "effect";

import { behavior } from "#/behavior.ts";
import { SINGLE_UNIT } from "#/numbers.ts";

/**
 * @internal
 */
export const ShowActive = behavior<never>()(
  "DorvelinShowActive",
  { active: Schema.Boolean },
  ({ node, whenChanged, after, latest }) =>
    Effect.sync(() => {
      const state = { shown: latest().active };
      whenChanged(({ active }) => {
        if (active && !state.shown) {
          after(SINGLE_UNIT, () => {
            node.scrollIntoView({ block: "nearest" });
          });
        }
        state.shown = active;
      });
    }),
);
