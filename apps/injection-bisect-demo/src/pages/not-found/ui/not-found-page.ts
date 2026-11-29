import type { Html } from "@effect/ui/html";
import { RouteLink } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";

import { AppRoute, COPY } from "#/shared/config/index.ts";

/** @stability experimental */
export const NotFoundPage = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  html.main
    .class("mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 py-12 md:px-8")
    .children(
      html.h1.class("text-2xl font-bold").children(COPY.notFound),
      RouteLink({ html, routes: AppRoute, route: AppRoute.Inspect() })
        .class("text-primary text-sm underline-offset-4 hover:underline")
        .children(COPY.backHome),
    );
