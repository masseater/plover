import type { AppHref, PageRoutes, RouteHref } from "@r_masseater/plover-model/app-definition";

type OrAnchor<To extends string> = To | `#${string}`;

/**
 * @hime5 plover.design-system.href.link-target
 * @stability experimental
 */
export type LinkTarget =
  | Readonly<{ href: OrAnchor<AppHref>; external?: false | undefined }>
  | Readonly<{ href: string; external: true }>;

/** @stability experimental */
export const href = <const To extends AppHref>(to: To): To => to;

/** @stability experimental */
export function hrefOf<Routes extends PageRoutes>(
  routes: Routes,
  route: Routes["Type"],
): RouteHref<Routes>;
export function hrefOf(routes: PageRoutes, route: Readonly<{ _tag: string }>): string {
  return routes.print(route);
}
