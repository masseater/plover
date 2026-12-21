import { Highlight, Mark, Pulse, Tone as Palette } from "@masseater.dev/plover/ui";
import type { HtmlElement, RegisteredTone } from "@masseater.dev/plover/ui";
import type { Html } from "effect/ui/html";

import type { Tone } from "#/inspection/index.ts";

/** @stability experimental */
export type Rect<Msg> = Html.SvgElement<Msg, never, SVGRectElement, "rect">;

/** @hime5 injection-bisect-demo.tone.highlights */
const HIGHLIGHTS: Readonly<Record<Tone, RegisteredTone>> = {
  none: Palette.card,
  pending: Palette.warning,
  miss: Palette.primary,
  hit: Palette.destructive,
  injection: Palette.destructive,
};

/** @hime5 injection-bisect-demo.tone.bars */
const BARS: Readonly<Record<Tone, RegisteredTone>> = {
  ...HIGHLIGHTS,
  none: Palette.muted,
};

/** @stability experimental */
export const highlighted = <Msg>(
  span: HtmlElement<Msg, "span">,
  { tone, answer }: Readonly<{ tone: Tone; answer: boolean }>,
): HtmlElement<Msg, "span"> => {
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
