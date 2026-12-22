import { Array as Arr, Schema, pipe } from "effect";

import { choiceIn } from "#/describe-choices/index.ts";
import { describePart, takes } from "#/describe-part/index.ts";

import { HeadlessPalette } from "./headless.ts";
import { eventFor } from "./state.ts";
import type { Props } from "./state.ts";

export { CommandItem, matchedCommands } from "./entries.ts";
export type { CommandGroup } from "./entries.ts";
export { CommandPaletteEvents, CommandPaletteProps } from "./state.ts";

/** @stability experimental */
export const CommandPalette = describePart(HeadlessPalette, {
  kind: "command-palette",
  anchors: ["input", "list"],
  items: ["item"],
  face: ({ items, path = [], busy }) => ({
    busy,
    options: items,
    value: pipe(path, Arr.join(" / ")),
  }),
  actions: {
    run: takes("Run a command, or open its page.", Schema.String, (props: Props, value) =>
      choiceIn(props.items, value, () => eventFor(props, value)),
    ),
  },
});
