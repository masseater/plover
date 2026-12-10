import type { Detection, Region } from "@r_masseater/injection-bisect";
import { cutoffFor, outcomeOf } from "@r_masseater/injection-bisect";
import { Array as Arr, String as Str, pipe } from "effect";

import { COPY } from "#/config/index.ts";

import type { InspectEvent } from "./event.ts";
import { COUNT, DOLLARS, PERCENT } from "./format.ts";

/** @hime5 injection-bisect-demo.log.log-line */
export interface LogLine {
  readonly key: string;
  readonly tone: "asked" | "answered" | "done" | "failed";
  readonly text: string;
}

/** @hime5 injection-bisect-demo.log.time-width */
const TIME_WIDTH = 6;

/** @hime5 injection-bisect-demo.log.next */
const NEXT = 1;

const stamp = (at: number): string => `+${Str.padStart(TIME_WIDTH)(String(Math.round(at)))}ms`;

const rangeOf = ({ start, end }: Readonly<{ start: number; end: number }>): string =>
  `[${start}, ${end})`;

const verdictOf = ({
  probability,
  model,
}: Readonly<{ probability: number; model: string }>): string => {
  const cutoff = cutoffFor(model);
  if (probability >= cutoff) {
    return COPY.over(cutoff);
  }
  return COPY.under(cutoff);
};

const cleanLabelOf = (detection: Detection): string => {
  if (outcomeOf(detection) === "unreadable") {
    return COPY.unread;
  }
  return COPY.clean;
};

const resultOf = (event: Extract<InspectEvent, { type: "done" }>): string => {
  if (event.detection.status === "clean") {
    return `${cleanLabelOf(event.detection)}  ${PERCENT.format(event.detection.probability)}`;
  }
  const regions = pipe(
    event.detection.regions,
    Arr.map((region: Region) => rangeOf(region)),
    Arr.join(" "),
  );
  return `${COPY.injected}  ${COPY.regions} ${regions}`;
};

const lineOf = (event: InspectEvent): LogLine => {
  const at = stamp(event.at);
  if (event.type === "asked") {
    return {
      key: `asked-${event.id}`,
      tone: "asked",
      text: `${at}  #${event.id}  ${event.depth + NEXT}${COPY.depth}  ${rangeOf(event)}  ${COUNT.format(event.end - event.start)}${COPY.chars}`,
    };
  }
  if (event.type === "answered") {
    return {
      key: `answered-${event.id}`,
      tone: "answered",
      text: `${at}  #${event.id}  ${PERCENT.format(event.probability)} ${verdictOf(event)}  ${Math.round(event.millis)}ms  ${COUNT.format(event.inputTokens)} tok  ${DOLLARS.format(event.cost)}  ${event.model}`,
    };
  }
  if (event.type === "done") {
    return { key: "done", tone: "done", text: `${at}  ${resultOf(event)}` };
  }
  return { key: "failed", tone: "failed", text: `${at}  ${event.reason}` };
};

export const logOf = (events: readonly InspectEvent[]): readonly LogLine[] =>
  pipe(
    events,
    Arr.map((event) => lineOf(event)),
  );
