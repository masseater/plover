import { Array as Arr } from "effect";
import type { View } from "effect/ui";

import { Button } from "#/draw-parts/index.ts";
import type { TunedSpec } from "#/tuner-setup/index.ts";

import type { TunerHtml } from "./controls.ts";
import { DECIDE_BUTTON } from "./deciding.ts";
import { tunerMessages } from "./messages.ts";
import type { TunerState } from "./model.ts";
import { TunerMessage } from "./tuner-message.ts";
import type { TunerMsg } from "./tuner-message.ts";

const { text } = tunerMessages;

const unavailable = (
  steps: readonly TunedSpec[],
): Readonly<{ disabled: boolean; focusableWhenDisabled: boolean }> => ({
  disabled: Arr.isReadonlyArrayEmpty(steps),
  focusableWhenDisabled: true,
});

/** @internal */
export const specActions = (
  html: TunerHtml,
  state: TunerState,
): readonly View.Content<TunerMsg>[] => [
  Button(html, {
    variant: "ghost",
    props: unavailable(state.past),
    onPress: TunerMessage.Undid(),
  }).children(text("undo")),
  Button(html, {
    variant: "ghost",
    props: unavailable(state.future),
    onPress: TunerMessage.Redid(),
  }).children(text("redo")),
  Button(html, { variant: "outline", onPress: TunerMessage.Reset() }).children(text("reset")),
  Button(html, { onPress: TunerMessage.Decided() })
    .attr("id", DECIDE_BUTTON)
    .children(text("decide")),
];
