import { TitledSection } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { Html } from "effect/ui/html";

import { COPY } from "#/features/why/model/copy.ts";

const codeBlock = <Msg>(html: Html.H<Msg>, code: string): HtmlElement<Msg, "pre"> =>
  html.pre
    .class("bg-muted overflow-x-auto rounded-lg p-4 text-xs leading-relaxed")
    .children(html.code.children(code));

/** @stability experimental */
export const Usage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  TitledSection({
    html,
    title: COPY.usage.title,
    children: [codeBlock(html, COPY.usage.install), codeBlock(html, COPY.usage.code)],
  });
