import { verbatim } from "@r_masseater/plover-model/i18n";
import { Array as Arr, pipe } from "effect";
import type { View } from "effect/ui";

import { Cluster, Stack, Text } from "#/layout/index.ts";
import { Heading } from "#/text/index.ts";

import { listed, segments } from "./controls.ts";
import type { Choice, TunerHtml } from "./controls.ts";
import { tunerMessages } from "./messages.ts";
import { CURRENT_PLAN, PLOVER_PLAN } from "./model.ts";
import type { TunerState } from "./model.ts";
import { specActions } from "./spec-actions.ts";
import { Looking, TunerMessage } from "./tuner-message.ts";
import type { TunerLooking, TunerMsg } from "./tuner-message.ts";

const { text } = tunerMessages;

const schemeChoices = (): readonly Choice<TunerLooking["scheme"]>[] =>
  pipe(
    Looking.fields.scheme.literals,
    Arr.map((value) => ({ value, label: text(value) })),
  );

const planChoices = (): readonly Choice<string>[] => [
  { value: CURRENT_PLAN, label: text("current") },
  { value: PLOVER_PLAN, label: text("plover") },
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
    ...specActions(html, state),
  );
  return Stack(html.header, { gap: "sm" }).children(
    Heading(html, { level: 1, size: "lg" }).children(text("title")),
    row,
    Text(html.output, { size: "sm", preserve: true }).children(verbatim(state.said)),
  );
};
