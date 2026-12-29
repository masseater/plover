import type { ActClock } from "@r_masseater/plover-ui/design-system/index.ts";

/** @hime5 plover.plover-act.studio.pace.frames */
const FRAMES = { fewest: 300, second: 60 };

/** @internal */
export const stepsOf = ({ seconds }: ActClock): number =>
  Math.max(FRAMES.fewest, Math.round(seconds * FRAMES.second));
