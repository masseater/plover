import { Icon } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { ArrowDownLeft, ArrowUpRight, CircleCheck, CircleX } from "lucide";
import type { IconNode } from "lucide";

import { messages } from "#/config/index.ts";
import { logOf } from "#/inspection/index.ts";
import type { InspectEvent, LogLine } from "#/inspection/index.ts";

/** @hime5 injection-bisect-demo.event-log.line-class */
const LINE_CLASS: Readonly<Record<LogLine["tone"], string>> = {
  asked: "text-muted-foreground",
  answered: "",
  done: "font-semibold",
  failed: "text-destructive",
};

/** @hime5 injection-bisect-demo.event-log.line-icon */
const LINE_ICON: Readonly<Record<LogLine["tone"], IconNode>> = {
  asked: ArrowUpRight,
  answered: ArrowDownLeft,
  done: CircleCheck,
  failed: CircleX,
};

const lineOf = <Msg>(html: Html.H<Msg>, line: LogLine): HtmlElement<Msg, "li"> =>
  html.li
    .key(line.key)
    .class("flex items-center gap-2", LINE_CLASS[line.tone])
    .children(Icon({ html, node: LINE_ICON[line.tone] }), line.text);

/** @stability experimental */
export const EventLog = <Msg>({
  html,
  events,
}: Readonly<{ html: Html.H<Msg>; events: readonly InspectEvent[] }>): HtmlElement<Msg, "div"> => {
  const lines = pipe(
    logOf(events),
    Arr.map((line) => lineOf(html, line)),
  );
  return html.div
    .class("flex flex-col gap-2")
    .children(
      html.h2.class("text-lg font-semibold").children(messages.text("log")),
      html.ol
        .class(
          "bg-muted/40 max-h-96 overflow-auto rounded-md border p-3 font-mono text-xs leading-relaxed whitespace-pre [&_svg]:size-3 [&_svg]:shrink-0",
        )
        .attr("role", "list")
        .children(lines),
    );
};
