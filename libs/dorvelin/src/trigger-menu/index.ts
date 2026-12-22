import { Array as Arr, Option, Result, Schema, pipe } from "effect";

import { describePart, takes } from "#/describe-part/index.ts";
import { stateless } from "#/flag.ts";

import { HeadlessTriggerMenu } from "./headless.ts";
import { TriggerMenuEvents } from "./state.ts";
import type { Props } from "./state.ts";

export { TriggerMenuEvents, TriggerMenuProps, TriggerSource } from "./state.ts";

/** @stability experimental */
export const TriggerMenu = describePart(HeadlessTriggerMenu, {
  kind: "trigger-menu",
  anchors: ["field", "list"],
  items: ["item"],
  face: ({ sources }: Props) => ({
    options: pipe(
      sources,
      Arr.flatMap(({ mark, items }) =>
        pipe(
          items,
          Arr.map(({ value, label, disabled }) => ({ value, label: mark + label, disabled })),
        ),
      ),
    ),
  }),
  actions: {
    insert: takes(
      "Put one candidate at the end of the text.",
      Schema.Struct({ mark: Schema.String, value: Schema.String }),
      ({ sources }: Props, { mark, value }) =>
        pipe(
          sources,
          Arr.findFirst((source) => source.mark === mark),
          Option.flatMap(({ items }) =>
            pipe(
              items,
              Arr.findFirst((item) => item.value === value && item.disabled !== true),
            ),
          ),
          Option.map(() => TriggerMenuEvents.Picked({ mark, value, at: stateless() })),
          Result.fromOption(() => `${mark}${value} is not offered`),
        ),
    ),
  },
});
