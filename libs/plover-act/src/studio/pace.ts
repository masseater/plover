import { CLOCK_KIND } from "@r_masseater/plover-ui/act";
import type { ActClock } from "@r_masseater/plover-ui/act";

import { SINGLE_UNIT } from "#/arithmetic/index.ts";

/** @hime5 plover.plover-act.studio.pace.frames */
const FRAMES = { second: 60, scroll: 300 };

/** @internal */
export const stepsOf = ({ kind, seconds }: ActClock): number => {
  const shown = Math.ceil(seconds * FRAMES.second);
  if (kind === CLOCK_KIND.scrolled) {
    return Math.max(FRAMES.scroll, shown);
  }
  return Math.max(SINGLE_UNIT, shown);
};
