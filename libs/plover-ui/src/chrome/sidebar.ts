import type { Html } from "effect/ui/html";

import { flagged, styled, trait } from "#/mark-element/index.ts";
import type { Attributed, HtmlElement } from "#/mark-element/index.ts";

/** @stability experimental */
export const SidebarFrame = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ collapsed: boolean; dense?: boolean }>,
): Out =>
  styled(element, "sidebar-frame", {
    "data-collapsed": flagged(options.collapsed),
    "data-dense": flagged(options.dense),
  });

/** @stability experimental */
export const SidebarHeading = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-heading");

/** @stability experimental */
export const SidebarGroups = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-groups");

/** @stability experimental */
export const SidebarMark = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ over?: boolean }> = {},
): Out => styled(element, "sidebar-mark", { "data-over": flagged(options.over) });

/** @stability experimental */
export const SidebarPanel = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-panel");

/** @stability experimental */
export const SidebarRail = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "button"> =>
  styled(html.button, "sidebar-rail", { type: "button", tabindex: "-1" });

/** @stability experimental */
export const SidebarGroup = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-group");

/** @stability experimental */
export const SidebarGroupLabel = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-group-label");

/** @stability experimental */
export const SidebarItem = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ news?: "unread" | "mention" | undefined; nested?: boolean }> = {},
): Out =>
  trait(element, {
    "data-sidebar-item": "",
    "data-news": options.news,
    "data-nested": flagged(options.nested),
  });

/** @stability experimental */
export const SidebarLabel = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-label");

/** @stability experimental */
export const SidebarInset = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-inset");

/** @hime5 plover.design-system.sidebar.width-variable */
const WIDTH_VARIABLE = "--ds-sidebar-width";

/** @stability experimental */
export const sizeSidebar = (node: HTMLElement, width: number): HTMLElement => {
  node.ownerDocument.documentElement.style.setProperty(WIDTH_VARIABLE, `${String(width)}px`);
  return node;
};
