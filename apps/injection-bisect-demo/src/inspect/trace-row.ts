import { verbatim } from "@r_masseater/plover";
import { Button, Indent, Text, indentOf } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { InspectMessage } from "#/inspect/inspect-model.ts";
import type { InspectMsg } from "#/inspect/inspect-model.ts";
import { millis, percent } from "#/inspect/inspection/index.ts";
import type { Answer, Row } from "#/inspect/inspection/index.ts";

import { ProbeBar } from "./probe-bar.ts";

type LocalizedText = ReturnType<typeof verbatim>;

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
}>): ReturnType<Html.H<InspectMsg>["li"]["attr"]> => {
  const focus = InspectMessage.FocusedProbe({ id: row.id });
  const blur = InspectMessage.LeftProbe();
  const cells = [
    Text(html.span, { quiet: true }).children(messages.text("probeId", { id: row.id })),
    Indent(Text(html.span, { truncate: true }), indentOf(row.depth)).children(excerpt),
    ProbeBar({ html, row, total }),
    Text(html.span, { numeric: true, align: "end" }).children(probabilityOf(row.answer)),
    Text(html.span, { numeric: true, quiet: true, align: "end" }).children(millisOf(row.answer)),
  ];
  const button = Button(html, { variant: "ghost", size: "sm" })
    .on("pointerenter", focus)
    .on("pointerleave", blur)
    .on("focus", focus)
    .on("blur", blur)
    .children(...cells);
  return html.li.key(String(row.id)).children(button);
};
