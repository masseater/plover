import { Heading, Link, Text, tones, Main } from "@r_masseater/plover/ui";
import type { Html } from "effect/ui/html";

import { AppRoute, messages } from "#/config/index.ts";

/** @stability experimental */
export const NotFoundPage = <Msg>(html: Html.H<Msg>): ReturnType<Html.H<Msg>["main"]["attr"]> => {
  const home = Link(html, { href: AppRoute.print(AppRoute.Inspect()), tone: tones().primary });
  return Main(html, { width: "sm", gap: "md", padding: "xl" }).children(
    Heading(html, { level: 1 }).children(messages.text("notFound")),
    Text(home, { size: "sm" }).children(messages.text("backHome")),
  );
};
