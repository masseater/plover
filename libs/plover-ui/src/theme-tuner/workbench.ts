import type { View } from "effect/ui";

import { Split, Stack } from "#/layout/index.ts";
import { tunedCss } from "#/tuner-setup/index.ts";
import type { TunerSetup } from "#/tuner-setup/index.ts";

import type { TunerHtml } from "./controls.ts";
import { knobs } from "./knobs.ts";
import type { TunerState } from "./model.ts";
import { previews } from "./previews.ts";
import type { TunerMsg } from "./tuner-message.ts";

/**
 * @hime5 plover.theme-tuner.set-up-html
 * @internal
 */
export type SetUpHtml = TunerHtml & Readonly<{ props: TunerSetup }>;

/** @internal */
export const workbench = (html: SetUpHtml, state: TunerState): View.Content<TunerMsg> => {
  const { theme, pages } = html.props;
  const css = tunedCss(theme, state.spec);
  const left = knobs(html, { spec: state.spec, looking: state.looking, base: theme });
  const right = previews(html, { looking: state.looking, css, pages });
  return Split(html.div, { width: "lg", gap: "lg" }).children(
    Stack(html.aside, { gap: "md" }).children(left),
    right,
  );
};
