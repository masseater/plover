import { Option, Result, Schema, pipe } from "effect";

import { locksOf } from "#/describe-choices/index.ts";
import { describePart, sets } from "#/describe-part/index.ts";

import { HeadlessColorPicker } from "./headless.ts";
import { ColorPickerEvents, rewritten } from "./state.ts";
import type { Props } from "./state.ts";

export { ColorPickerEvents, ColorPickerLabels, ColorPickerProps, ColorSwatch } from "./state.ts";

/** @stability experimental */
export const ColorPicker = describePart(HeadlessColorPicker, {
  kind: "color-picker",
  anchors: ["root"],
  face: (props) => ({ ...locksOf(props), value: props.value, options: props.swatches }),
  actions: {
    set: sets("Set the color, as CSS text such as #1e90ff.", Schema.String, (props: Props, text) =>
      pipe(
        rewritten(props, text),
        Option.map((value) => ColorPickerEvents.Changed({ value, settled: true })),
        Result.fromOption(() => `${text} is not a color`),
      ),
    ),
  },
});
