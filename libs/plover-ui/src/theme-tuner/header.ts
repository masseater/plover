import { verbatim } from "@r_masseater/plover-model/i18n/index.ts";
import { Array as Arr } from "effect";
import type { View } from "effect/ui";

import { Button, Cluster, Heading, Stack, Text } from "#/design-system/index.ts";

import { listed, segments } from "./controls.ts";
import type { Choice, TunerHtml } from "./controls.ts";
import { DECIDE_BUTTON } from "./deciding.ts";
import { tunerMessages } from "./messages.ts";
import { CURRENT_PLAN, PLOVER_PLAN } from "./model.ts";
import type { TunerState } from "./model.ts";
import type { TunedSpec } from "./spec.ts";
import { TunerMessage } from "./tuner-message.ts";
import type { TunerLooking, TunerMsg } from "./tuner-message.ts";

const { text } = tunerMessages;

const schemeChoices = (): readonly Choice<TunerLooking["scheme"]>[] => [
  { value: "light", label: text("light") },
  { value: "dark", label: text("dark") },
  { value: "both", label: text("both") },
];

const planChoices = (): readonly Choice<string>[] => [
  { value: CURRENT_PLAN, label: text("current") },
  { value: PLOVER_PLAN, label: text("plover") },
];

const unavailable = (
  steps: readonly TunedSpec[],
): Readonly<{ disabled: boolean; focusableWhenDisabled: boolean }> => ({
  disabled: Arr.isReadonlyArrayEmpty(steps),
  focusableWhenDisabled: true,
});

const actions = (html: TunerHtml, state: TunerState): readonly View.Content<TunerMsg>[] => [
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

/** @internal */
export const header = (html: TunerHtml, state: TunerState): View.Content<TunerMsg> => {
  const plan = listed(html, {
    key: "plan",
    label: text("plan"),
    value: state.plan,
    choices: planChoices(),
    picked: (picked) => TunerMessage.PickedPlan({ plan: picked }),
  });
  const scheme = segments(html, {
    key: "scheme",
    label: text("scheme"),
    value: state.looking.scheme,
    choices: schemeChoices(),
    picked: (picked) => TunerMessage.Looked({ patch: { scheme: picked } }),
  });
  const row = Cluster(html.div, { gap: "md", align: "end" }).children(
    plan,
    scheme,
    ...actions(html, state),
  );
  return Stack(html.header, { gap: "sm" }).children(
    Heading(html, { level: 1, size: "lg" }).children(text("title")),
    row,
    Text(html.output, { size: "sm", preserve: true }).children(verbatim(state.said)),
  );
};
