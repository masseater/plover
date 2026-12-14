import type { HtmlElement } from "@masseater.dev/effect-ui";
import { verbatim } from "@masseater.dev/plover";
import type { LocalizedText } from "@masseater.dev/plover";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { InspectMessage } from "#/inspect/inspect-model.ts";
import type { InspectMsg } from "#/inspect/inspect-model.ts";
import { millis, percent } from "#/inspection/index.ts";
import type { Answer, Row } from "#/inspection/index.ts";

import { ProbeBar } from "./probe-bar.ts";

/** @hime5 injection-bisect-demo.trace-row.depth-indent */
const DEPTH_INDENT = ["ps-0", "ps-3", "ps-6", "ps-9", "ps-12", "ps-15", "ps-18", "ps-21"];

/** @hime5 injection-bisect-demo.trace-row.deepest */
const DEEPEST = DEPTH_INDENT.length - DEPTH_INDENT.indexOf("ps-3");

const probabilityOf = (answer: Answer): LocalizedText => {
  if (answer.status === "answered") {
    return percent(answer.probability);
  }
  return verbatim("…");
};

const millisOf = (answer: Answer): LocalizedText => {
  if (answer.status === "answered") {
    return millis(answer.millis);
  }
  return verbatim("");
};

/** @stability experimental */
export const TraceRow = ({
  html,
  row,
  excerpt,
  total,
}: Readonly<{
  html: Html.H<InspectMsg>;
  row: Row;
  excerpt: string;
  total: number;
}>): HtmlElement<InspectMsg, "li"> => {
  const focus = InspectMessage.FocusedProbe({ id: row.id });
  const blur = InspectMessage.LeftProbe();
  const indent = DEPTH_INDENT[Math.min(row.depth, DEEPEST)] ?? "";
  const cells = [
    html.span
      .class("text-muted-foreground w-8 shrink-0")
      .children(messages.text("probeId", { id: row.id })),
    html.span.class("min-w-0 flex-1 truncate", indent).children(excerpt),
    ProbeBar({ html, row, total }),
    html.span.class("w-14 shrink-0 text-end").children(probabilityOf(row.answer)),
    html.span.class("text-muted-foreground w-14 shrink-0 text-end").children(millisOf(row.answer)),
  ];
  const button = html.button
    .attr("type", "button")
    .class(
      "hover:bg-muted focus-visible:bg-muted flex w-full items-center gap-2 rounded px-1 py-0.5 text-start font-mono text-xs outline-none",
    )
    .on("pointerenter", focus)
    .on("pointerleave", blur)
    .on("focus", focus)
    .on("blur", blur)
    .children(...cells);
  return html.li.key(String(row.id)).children(button);
};
