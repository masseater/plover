import type { Html } from "effect/ui/html";

import { toneOf } from "#/inspect/inspection/index.ts";
import type { Answer, Row } from "#/inspect/inspection/index.ts";

import { barOf } from "./tone.ts";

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
    .attrs({
      "aria-hidden": "true",
      width: "100%",
      height: String(BAR_HEIGHT),
      viewBox: `0 0 ${SCALE} ${BAR_HEIGHT}`,
      preserveAspectRatio: "none",
    })
    .children(
      barOf(html.rect, toneOf(row.answer)).attrs({
        x: String((row.askedAt / total) * SCALE),
        width: String(width),
        height: String(BAR_HEIGHT),
      }),
    );
};
