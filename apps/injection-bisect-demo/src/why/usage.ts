import { TitledSection } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { verbatim } from "@masseater.dev/plover";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { CODE, INSTALL } from "#/why/copy.ts";

const codeBlock = <Msg>(html: Html.H<Msg>, code: string): HtmlElement<Msg, "pre"> =>
  html.pre
    .class("bg-muted overflow-x-auto rounded-lg p-4 text-xs leading-relaxed")
    .attr("translate", "no")
    .children(html.code.children(verbatim(code)));

/** @stability experimental */
export const Usage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  TitledSection({
    html,
    title: messages.text("whyUsage"),
    children: [codeBlock(html, INSTALL), codeBlock(html, CODE)],
  });
