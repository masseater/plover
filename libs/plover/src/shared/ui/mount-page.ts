import type { Router, View } from "@effect/ui";
import type { Html } from "@effect/ui/html";

import type { Remote } from "#/shared/model/index.ts";

/** @stability experimental */
export type PageNeeds = Remote | Router.Services;

/** @stability experimental */
export type PageView<Msg> = View.Content<Msg, PageNeeds>;

/** @stability experimental */
export type Pages<Route extends Readonly<{ _tag: string }>, Msg, Key extends Route["_tag"]> = {
  readonly [Name in Key]: (route: Extract<Route, Readonly<{ _tag: Name }>>) => PageView<Msg>;
};

/** @stability experimental */
export type PageOptions<Route> = Readonly<{ key: string; props: Readonly<{ route: Route }> }>;

/** @stability experimental */
export const mountPage =
  <Route>(routes: Readonly<{ printPath: (route: Route) => string }>) =>
  <Msg, Shown extends Route>(
    html: Html.H<Msg>,
    page: (html: Html.H<Msg>, options: PageOptions<Shown>) => PageView<Msg>,
  ) =>
  (route: Shown): PageView<Msg> =>
    page(html, { key: routes.printPath(route), props: { route } });
