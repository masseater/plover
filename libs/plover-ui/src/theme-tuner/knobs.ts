import { verbatim } from "@r_masseater/plover-model/i18n";
import { MODES, pairedTokens } from "@r_masseater/plover-theme/define-theme";
import type {
  Density,
  HeadingWeight,
  Mode,
  PairedToken,
  Radius,
  Theme,
} from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, pipe } from "effect";
import type { View } from "effect/ui";

import { Stack } from "#/design-system/index.ts";
import { SIDES, fontsOffered, pairIn, seededPalettes, withColor } from "#/tuner-setup/index.ts";
import type { Side, TunedSpec } from "#/tuner-setup/index.ts";

import { dial, listed, segments } from "./controls.ts";
import type { Choice, TunerHtml } from "./controls.ts";
import { tunerMessages } from "./messages.ts";
import { Looking, TunerMessage } from "./tuner-message.ts";
import type { TunerLooking, TunerMsg } from "./tuner-message.ts";
import { tunerTabs } from "./tuner-tabs.ts";

/** @hime5 plover.theme-tuner.full-turn */
const FULL_TURN = 360;

/** @hime5 plover.theme-tuner.chroma-limit */
const CHROMA_LIMIT = 0.37;

/** @hime5 plover.theme-tuner.fine-step */
const FINE_STEP = 0.005;

const { text } = tunerMessages;

const radiusChoices = (): readonly Choice<Radius>[] => [
  { value: "none", label: text("none") },
  { value: "sm", label: text("small") },
  { value: "md", label: text("medium") },
  { value: "lg", label: text("large") },
];

const densityChoices = (): readonly Choice<Density>[] => [
  { value: "compact", label: text("compact") },
  { value: "default", label: text("normal") },
  { value: "comfortable", label: text("comfortable") },
];

const weightChoices = (): readonly Choice<HeadingWeight>[] => [
  { value: "light", label: text("thin") },
  { value: "regular", label: text("regular") },
  { value: "bold", label: text("bold") },
];

const modeChoices = (): readonly Choice<Mode>[] =>
  pipe(
    MODES,
    Arr.map((value) => ({ value, label: text(value) })),
  );

const sideChoices = (): readonly Choice<Side>[] =>
  pipe(
    SIDES,
    Arr.map((value) => ({ value, label: text(value) })),
  );

/** @hime5 plover.theme-tuner.token-choices */
const TOKEN_CHOICES: readonly Choice<PairedToken>[] = pipe(
  pairedTokens(),
  Arr.map((value) => ({ value, label: verbatim(value) })),
);

const hues = (html: TunerHtml, spec: TunedSpec): readonly View.Content<TunerMsg>[] => [
  dial(html, {
    key: "primary-hue",
    label: text("primaryHue"),
    value: spec.primaryHue,
    min: 0,
    max: FULL_TURN,
    step: 1,
    moved: (primaryHue) =>
      TunerMessage.Moved({ patch: { primaryHue, ...seededPalettes({ ...spec, primaryHue }) } }),
  }),
  dial(html, {
    key: "neutral-hue",
    label: text("neutralHue"),
    value: spec.neutralHue,
    min: 0,
    max: FULL_TURN,
    step: 1,
    moved: (neutralHue) =>
      TunerMessage.Moved({ patch: { neutralHue, ...seededPalettes({ ...spec, neutralHue }) } }),
  }),
];

const basics = (html: TunerHtml, spec: TunedSpec): View.Content<TunerMsg> =>
  Stack(html.div, { gap: "md" }).children(
    ...hues(html, spec),
    segments(html, {
      key: "radius",
      label: text("radius"),
      value: spec.radius,
      choices: radiusChoices(),
      picked: (radius) => TunerMessage.Chose({ patch: { radius } }),
    }),
    segments(html, {
      key: "density",
      label: text("density"),
      value: spec.density,
      choices: densityChoices(),
      picked: (density) => TunerMessage.Chose({ patch: { density } }),
    }),
    segments(html, {
      key: "weight",
      label: text("weight"),
      value: spec.headingWeight,
      choices: weightChoices(),
      picked: (headingWeight) => TunerMessage.Chose({ patch: { headingWeight } }),
    }),
  );

const colorDials = (
  html: TunerHtml,
  spec: TunedSpec,
  looking: TunerLooking,
): readonly View.Content<TunerMsg>[] => {
  const where = { mode: looking.mode, name: looking.token, side: looking.side };
  const color = pairIn(spec, looking.mode, looking.token)[looking.side];
  const moved = (patch: Partial<typeof color>): TunerMsg =>
    TunerMessage.Moved({ patch: withColor(spec, where, { ...color, ...patch }) });
  return [
    dial(html, {
      key: "lightness",
      label: text("lightness"),
      value: color.lightness,
      min: 0,
      max: 1,
      step: 0.01,
      moved: (lightness) => moved({ lightness }),
    }),
    dial(html, {
      key: "chroma",
      label: text("chroma"),
      value: color.chroma,
      min: 0,
      max: CHROMA_LIMIT,
      step: FINE_STEP,
      moved: (chroma) => moved({ chroma }),
    }),
    dial(html, {
      key: "hue",
      label: text("hue"),
      value: color.hue,
      min: 0,
      max: FULL_TURN,
      step: 1,
      moved: (hue) => moved({ hue }),
    }),
  ];
};

const colors = (html: TunerHtml, spec: TunedSpec, looking: TunerLooking): View.Content<TunerMsg> =>
  Stack(html.div, { gap: "md" }).children(
    listed(html, {
      key: "token",
      label: text("token"),
      value: looking.token,
      choices: TOKEN_CHOICES,
      picked: (token) => TunerMessage.Looked({ patch: { token } }),
    }),
    segments(html, {
      key: "mode",
      label: text("palette"),
      value: looking.mode,
      choices: modeChoices(),
      picked: (mode) => TunerMessage.Looked({ patch: { mode } }),
    }),
    segments(html, {
      key: "side",
      label: text("side"),
      value: looking.side,
      choices: sideChoices(),
      picked: (side) => TunerMessage.Looked({ patch: { side } }),
    }),
    ...colorDials(html, spec, looking),
  );

const fontChoices = (base: Theme): readonly Choice<string>[] =>
  pipe(
    fontsOffered(base),
    Arr.map((value) => ({ value, label: verbatim(value) })),
  );

const type = (html: TunerHtml, spec: TunedSpec, base: Theme): View.Content<TunerMsg> =>
  Stack(html.div, { gap: "md" }).children(
    listed(html, {
      key: "body",
      label: text("body"),
      value: spec.body,
      choices: fontChoices(base),
      picked: (body) => TunerMessage.Chose({ patch: { body } }),
    }),
    listed(html, {
      key: "display",
      label: text("display"),
      value: spec.display,
      choices: fontChoices(base),
      picked: (display) => TunerMessage.Chose({ patch: { display } }),
    }),
  );

/** @internal */
export const knobs = (
  html: TunerHtml,
  options: Readonly<{ spec: TunedSpec; looking: TunerLooking; base: Theme }>,
): View.Content<TunerMsg> => {
  const { spec, looking, base } = options;
  const drawn = {
    basic: basics(html, spec),
    colors: colors(html, spec, looking),
    type: type(html, spec, base),
  };
  return tunerTabs(html, {
    key: "knobs",
    label: text("knobs"),
    labelOf: (tab) => text(tab),
    gap: "md",
    tabs: Looking.fields.knobs.literals,
    value: looking.knobs,
    picked: (tab) => TunerMessage.Looked({ patch: { knobs: tab } }),
    drawn: (tab) => [drawn[tab]],
  });
};
