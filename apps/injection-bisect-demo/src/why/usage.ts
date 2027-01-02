import { verbatim } from "@r_masseater/plover";
import { Code, Heading, Stack } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { CODE, INSTALL } from "#/why/usage-copy.ts";

const codeBlock = <Msg>(html: Html.H<Msg>, code: string): ReturnType<Html.H<Msg>["pre"]["attr"]> =>
  Code(html.pre)
    .attr("translate", "no")
    .children(html.code.children(verbatim(code)));

/** @stability experimental */
export const Usage = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["section"]["attr"]> =>
  Stack(html.section, { gap: "md" }).children(
    Heading(html, { level: 2 }).children(messages.text("whyUsage")),
    codeBlock(html, INSTALL),
    codeBlock(html, CODE),
  );
