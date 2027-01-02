import { Highlight, Mark, Pulse, tones } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";

import type { Tone } from "#/inspect/inspection/index.ts";

type RegisteredTone = Parameters<typeof Mark>[1]["tone"];

/** @stability experimental */
export type Rect<Msg> = Html.SvgElement<Msg, never, SVGRectElement, "rect">;

/** @hime5 injection-bisect-demo.tone.highlights */
const HIGHLIGHTS: Readonly<Record<Tone, RegisteredTone>> = {
  none: tones().card,
  pending: tones().warning,
  miss: tones().primary,
  hit: tones().destructive,
  injection: tones().destructive,
};

/** @hime5 injection-bisect-demo.tone.bars */
const BARS: Readonly<Record<Tone, RegisteredTone>> = {
  ...HIGHLIGHTS,
  none: tones().muted,
};

/** @stability experimental */
export const highlighted = <Msg>(
  span: ReturnType<Html.H<Msg>["span"]["attr"]>,
  { tone, answer }: Readonly<{ tone: Tone; answer: boolean }>,
): ReturnType<Html.H<Msg>["span"]["attr"]> => {
  if (tone === "none" && !answer) {
    return span;
  }
  const marked = Highlight(span, {
    tone: HIGHLIGHTS[tone],
    strong: tone === "injection",
    dashed: answer,
  });
  if (tone === "pending") {
    return Pulse(marked);
  }
  return marked;
};

/** @stability experimental */
export const barOf = <Msg>(rect: Rect<Msg>, tone: Tone): Rect<Msg> => {
  const bar = Mark(rect, { tone: BARS[tone] });
  if (tone === "pending") {
    return Pulse(bar);
  }
  return bar;
};
