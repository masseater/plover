import { cutoffFor, outcomeOf } from "@r_masseater/injection-bisect";
import { verbatim } from "@r_masseater/plover";
import { Array as Arr, String as Str, pipe } from "effect";

import { messages } from "#/config/index.ts";

import type { InspectEvent } from "./event.ts";
import { count, dollars, millis, percent } from "./format.ts";

type Region = Extract<
  Parameters<typeof outcomeOf>[0],
  { readonly status: "injected" }
>["regions"][number];

type Detection = Parameters<typeof outcomeOf>[0];

type LocalizedText = ReturnType<typeof verbatim>;

/**
 * @hime5 injection-bisect-demo.log.log-line
 * @stability experimental
 */
export interface LogLine {
  readonly key: string;
  readonly tone: "asked" | "answered" | "done" | "failed";
  readonly text: LocalizedText;
}

/** @hime5 injection-bisect-demo.log.time-width */
const TIME_WIDTH = 6;

/** @hime5 injection-bisect-demo.log.next */
const NEXT = 1;

const stamp = (at: number): LocalizedText => {
  const ms = String(Math.round(at));
  return messages.text("logStamp", { ms: Str.padStart(TIME_WIDTH)(ms) });
};

const rangeOf = ({ start, end }: Readonly<{ start: number; end: number }>): LocalizedText =>
  verbatim(`[${start}, ${end})`);

const verdictOf = ({
  probability,
  model,
}: Readonly<{ probability: number; model: string }>): LocalizedText => {
  const cutoff = cutoffFor(model);
  if (probability >= cutoff) {
    return messages.text("over", { cutoff });
  }
  return messages.text("under", { cutoff });
};

const cleanLabelOf = (detection: Detection): LocalizedText => {
  if (outcomeOf(detection) === "unreadable") {
    return messages.text("unread");
  }
  return messages.text("clean");
};

const resultOf = (event: Extract<InspectEvent, { type: "done" }>): LocalizedText => {
  if (event.detection.status === "clean") {
    return messages.text("logClean", {
      label: cleanLabelOf(event.detection),
      probability: percent(event.detection.probability),
    });
  }
  const regions = pipe(
    event.detection.regions,
    Arr.map((region: Region) => rangeOf(region)),
    Arr.join(" "),
  );
  return messages.text("logInjected", { regions });
};

type Logged = Exclude<InspectEvent, Readonly<{ type: "planned" }>>;

const isLogged = (event: InspectEvent): event is Logged => event.type !== "planned";

const lineOf = (event: Logged): LogLine => {
  const at = stamp(event.at);
  if (event.type === "asked") {
    return {
      key: `asked-${event.id}`,
      tone: "asked",
      text: messages.text("logAsked", {
        at,
        id: event.id,
        depth: event.depth + NEXT,
        range: rangeOf(event),
        chars: count(event.end - event.start),
      }),
    };
  }
  if (event.type === "answered") {
    return {
      key: `answered-${event.id}`,
      tone: "answered",
      text: messages.text("logAnswered", {
        at,
        id: event.id,
        probability: percent(event.probability),
        verdict: verdictOf(event),
        millis: millis(event.millis),
        tokens: count(event.inputTokens),
        cost: dollars(event.cost),
        model: event.model,
      }),
    };
  }
  if (event.type === "done") {
    return {
      key: "done",
      tone: "done",
      text: messages.text("logLine", { at, text: resultOf(event) }),
    };
  }
  return {
    key: "failed",
    tone: "failed",
    text: messages.text("logLine", { at, text: event.reason }),
  };
};

/** @stability experimental */
export const logOf = (events: readonly InspectEvent[]): readonly LogLine[] =>
  pipe(
    events,
    Arr.filter(isLogged),
    Arr.map((event) => lineOf(event)),
  );
