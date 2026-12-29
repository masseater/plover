import type { ActClock } from "@r_masseater/plover-ui/act";

import { ONE } from "#/arithmetic/index.ts";

/** @hime5 plover.plover-act.studio.pace.frames */
const FRAMES = { second: 60, scroll: 300 };

/** @internal */
export const stepsOf = ({ kind, seconds }: ActClock): number => {
  const shown = Math.ceil(seconds * FRAMES.second);
  if (kind === "scrolled") {
    return Math.max(FRAMES.scroll, shown);
  }
  return Math.max(ONE, shown);
};
