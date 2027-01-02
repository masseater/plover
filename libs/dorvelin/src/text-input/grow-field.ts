import { Effect, Schema } from "effect";

import { behavior } from "#/behaviors/index.ts";

/** @internal */
export const GrowField = behavior<never>()(
  "DorvelinGrowField",
  { value: Schema.String },
  ({ node, signal, whenChanged }) =>
    Effect.sync(() => {
      const grow = (): void => {
        node.style.height = "auto";
        const borders = node.offsetHeight - node.clientHeight;
        node.style.height = `${node.scrollHeight + borders}px`;
      };
      node.style.resize = "none";
      grow();
      whenChanged(grow);
      node.addEventListener("input", grow, { signal });
      globalThis.addEventListener("resize", grow, { signal });
    }),
);
