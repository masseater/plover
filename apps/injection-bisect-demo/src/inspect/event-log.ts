import {
  Cluster,
  Heading,
  Icon,
  Scroller,
  Stack,
  Surface,
  Text,
  Tone,
} from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { ArrowDownLeft, ArrowUpRight, CircleCheck, CircleX } from "lucide";
import type { IconNode } from "lucide";

import { messages } from "#/config/index.ts";
import { logOf } from "#/inspection/index.ts";
import type { InspectEvent, LogLine } from "#/inspection/index.ts";

/** @hime5 injection-bisect-demo.event-log.line-icon */
const LINE_ICON: Readonly<Record<LogLine["tone"], IconNode>> = {
  asked: ArrowUpRight,
  answered: ArrowDownLeft,
  done: CircleCheck,
  failed: CircleX,
};

const lineOf = <Msg>(html: Html.H<Msg>, line: LogLine): HtmlElement<Msg, "li"> =>
  Text(Cluster(html.li, { gap: "xs", nowrap: true }), {
    quiet: line.tone === "asked",
    bold: line.tone === "done",
    ...(line.tone === "failed" && { tone: Tone.destructive }),
  })
    .key(line.key)
    .children(
      Icon(html, { node: LINE_ICON[line.tone], size: "sm" }),
      html.span.children(line.text),
    );

/** @stability experimental */
export const EventLog = <Msg>({
  html,
  events,
}: Readonly<{ html: Html.H<Msg>; events: readonly InspectEvent[] }>): HtmlElement<Msg, "div"> => {
  const lines = pipe(
    logOf(events),
    Arr.map((line) => lineOf(html, line)),
  );
  const list = Text(Stack(html.ol, { gap: "none" }), { size: "xs", mono: true, preserve: true })
    .attr("role", "list")
    .children(lines);
  const frame = Surface(html.div, { tone: Tone.muted, padding: "sm" });
  return Stack(html.div, { gap: "sm" }).children(
    Heading(html, { level: 2 }).children(messages.text("log")),
    Scroller(frame, { maxHeight: "lg" }).children(list),
  );
};
