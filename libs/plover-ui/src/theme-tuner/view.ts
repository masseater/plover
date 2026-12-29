import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import type { View } from "effect/ui";

import { AppFrame, Main, Split, Stack } from "#/design-system/index.ts";
import { tunedCss } from "#/tuner-setup/index.ts";
import type { TunerSetup } from "#/tuner-setup/index.ts";

import type { TunerHtml } from "./controls.ts";
import { header } from "./header.ts";
import { knobs } from "./knobs.ts";
import type { TunerState } from "./model.ts";
import { previews } from "./previews.ts";
import type { TunerMsg } from "./tuner-message.ts";

/** @internal */
export const tunerView = (
  html: TunerHtml & { readonly props: TunerSetup },
  state: TunerState,
): View.Content<TunerMsg, FrameServices> => {
  const { theme, pages } = html.props;
  const css = tunedCss(theme, state.spec);
  const left = knobs(html, { spec: state.spec, looking: state.looking, base: theme });
  const right = previews(html, { looking: state.looking, css, pages });
  const content = Main(html, { width: "full", gap: "md" }).children(
    header(html, state),
    Split(html.div, { width: "lg", gap: "lg" }).children(
      Stack(html.aside, { gap: "md" }).children(left),
      right,
    ),
  );
  return AppFrame(html, { direction: "ltr", online: true, content });
};
