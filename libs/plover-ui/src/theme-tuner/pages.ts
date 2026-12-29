import { verbatim } from "@r_masseater/plover-model/i18n";
import { pairedTokens } from "@r_masseater/plover-theme/define-theme";
import type { PairedToken } from "@r_masseater/plover-theme/define-theme";
import { Array as Arr, Schema, pipe } from "effect";
import type { View } from "effect/ui";
import { Html } from "effect/ui/html";

import { AppFrame } from "#/app-frame/index.ts";
import { Grid, Main, Surface, Text } from "#/layout/index.ts";
import { Specimen } from "#/specimen/index.ts";
import { Heading } from "#/text/index.ts";

import { tunerMessages } from "./messages.ts";

/**
 * @hime5 plover.theme-tuner.specimen-page
 * @internal
 */
export const SpecimenPage = Html.component({
  name: "SpecimenPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: {},
  view: (html) => {
    const content = Main(html, { gap: "lg" }).children(
      Heading(html, { level: 1 }).children(tunerMessages.text("specimen")),
      Specimen(html, {}),
    );
    return AppFrame(html, { direction: "ltr", online: true, content });
  },
});

const swatch =
  (html: Html.H<never>) =>
  (tone: PairedToken): View.Content<never> => {
    const name = Text(html.p, { bold: true }).children(verbatim(tone));
    const sample = Text(html.p).children(verbatim("Aa あア 123"));
    return Surface(html.div, { tone, padding: "md", gap: "xs" }).key(tone).children(name, sample);
  };

const toneText =
  (html: Html.H<never>) =>
  (tone: PairedToken): View.Content<never> =>
    Text(html.p, { tone })
      .key(tone)
      .children(verbatim(`${tone}: Aa あア 123`));

/**
 * @hime5 plover.theme-tuner.swatches-page
 * @internal
 */
export const SwatchesPage = Html.component({
  name: "SwatchesPage",
  model: Schema.Struct({}),
  message: Schema.Never,
}).make({
  init: () => ({}),
  update: {},
  view: (html) => {
    const surfaces = pipe(pairedTokens(), Arr.map(swatch(html)));
    const texts = pipe(pairedTokens(), Arr.map(toneText(html)));
    const content = Main(html, { gap: "lg" }).children(
      Heading(html, { level: 1 }).children(tunerMessages.text("swatches")),
      Grid(html.div, { gap: "md", min: "sm" }).children(surfaces),
      Grid(html.div, { gap: "xs", min: "sm" }).children(texts),
    );
    return AppFrame(html, { direction: "ltr", online: true, content });
  },
});
