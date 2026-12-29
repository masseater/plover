import type { FrameServices } from "@r_masseater/plover-model/app-definition";
import type { View } from "effect/ui";

import { AppFrame } from "#/app-frame/index.ts";
import { Main } from "#/layout/index.ts";

import { header } from "./header.ts";
import type { TunerState } from "./model.ts";
import type { TunerMsg } from "./tuner-message.ts";
import { workbench } from "./workbench.ts";
import type { SetUpHtml } from "./workbench.ts";

/** @internal */
export const tunerView = (
  html: SetUpHtml,
  state: TunerState,
): View.Content<TunerMsg, FrameServices> => {
  const content = Main(html, { width: "full", gap: "md" }).children(
    header(html, state),
    workbench(html, state),
  );
  return AppFrame(html, { direction: "ltr", online: true, content });
};
