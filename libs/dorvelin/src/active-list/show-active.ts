import { Schema } from "effect";

import { behavior } from "#/behaviors/behavior.ts";
import { ONE } from "#/numbers.ts";

/**
 * @hime5 dorvelin.active-list.show-active
 * @internal
 */
export const ShowActive = behavior<never>()(
  "DorvelinShowActive",
  { active: Schema.Boolean },
  ({ node, whenChanged, after, latest }) => {
    const state = { shown: latest().active };
    whenChanged(({ active }) => {
      if (active && !state.shown) {
        after(ONE, () => {
          node.scrollIntoView({ block: "nearest" });
        });
      }
      state.shown = active;
    });
  },
);
