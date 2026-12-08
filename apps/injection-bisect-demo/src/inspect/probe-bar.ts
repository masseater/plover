import type { Html } from "effect/ui/html";

import { toneOf } from "#/inspection/index.ts";
import type { Answer, Row } from "#/inspection/index.ts";

import { BAR_CLASS } from "./tone.ts";

/** @hime5 injection-bisect-demo.probe-bar.scale */
const SCALE = 1000;

/** @hime5 injection-bisect-demo.probe-bar.bar-height */
const BAR_HEIGHT = 10;

/** @hime5 injection-bisect-demo.probe-bar.min-width */
const MIN_WIDTH = 4;

const endOf = (answer: Answer, total: number): number => {
  if (answer.status === "answered") {
    return answer.answeredAt;
  }
  return total;
};

/** @stability experimental */
export const ProbeBar = <Msg>({
  html,
  row,
  total,
}: Readonly<{ html: Html.H<Msg>; row: Row; total: number }>): Html.SvgElement<
  Msg,
  never,
  SVGSVGElement,
  "svg"
> => {
  const width = Math.max(((endOf(row.answer, total) - row.askedAt) / total) * SCALE, MIN_WIDTH);
  return html.svg
    .class("bg-muted/50 h-2.5 min-w-0 flex-1 rounded-sm")
    .attrs({
      "aria-hidden": "true",
      viewBox: `0 0 ${SCALE} ${BAR_HEIGHT}`,
      preserveAspectRatio: "none",
    })
    .children(
      html.rect.class(BAR_CLASS[toneOf(row.answer)]).attrs({
        x: String((row.askedAt / total) * SCALE),
        width: String(width),
        height: String(BAR_HEIGHT),
      }),
    );
};
