import { verbatim } from "@masseater.dev/plover";
import { Code, Heading, Stack } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { CODE, INSTALL } from "#/why/copy.ts";

const codeBlock = <Msg>(html: Html.H<Msg>, code: string): HtmlElement<Msg, "pre"> =>
  Code(html.pre)
    .attr("translate", "no")
    .children(html.code.children(verbatim(code)));

/** @stability experimental */
export const Usage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  Stack(html.section, { gap: "md" }).children(
    Heading(html, { level: 2 }).children(messages.text("whyUsage")),
    codeBlock(html, INSTALL),
    codeBlock(html, CODE),
  );
