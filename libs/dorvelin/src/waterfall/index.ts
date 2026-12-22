import { Array as Arr, Schema, pipe } from "effect";

import { choiceIn } from "#/describe-choices/index.ts";
import { describePart, sets, takes } from "#/describe-part/index.ts";

import { HeadlessWaterfall, WaterfallEvents } from "./headless.ts";
import type { WaterfallProps } from "./headless.ts";

export { WaterfallEvents, WaterfallProps } from "./headless.ts";
export { TimeWindow, WaterfallSpan, ticksIn } from "./layout.ts";

type Props = typeof WaterfallProps.Type;

const spanChoices = ({
  spans,
}: Props): readonly { readonly value: string; readonly label: string }[] =>
  pipe(
    spans,
    Arr.map(({ id, label }) => ({ value: id, label })),
  );

/** @stability experimental */
export const Waterfall = describePart(HeadlessWaterfall, {
  kind: "waterfall",
  anchors: ["root"],
  items: ["row"],
  face: (props) => ({ value: props.value, options: spanChoices(props) }),
  actions: {
    set: sets("Pick one span.", Schema.String, (props, value) =>
      choiceIn(spanChoices(props), value, (picked) => WaterfallEvents.Picked({ value: picked })),
    ),
    toggle: takes(
      "Open or close the spans under one span.",
      Schema.Struct({ value: Schema.String, open: Schema.Boolean }),
      (props, { value, open }) =>
        choiceIn(spanChoices(props), value, () => WaterfallEvents.Toggled({ value, open })),
    ),
  },
});
