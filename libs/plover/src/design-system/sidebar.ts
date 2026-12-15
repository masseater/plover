import type { Html } from "effect/ui/html";

import { flagged, styled, trait } from "./attributed.ts";
import type { Attributed } from "./attributed.ts";
import type { HtmlElement } from "./element.ts";

/** @stability experimental */
export const SidebarFrame = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ collapsed: boolean }>,
): Out => styled(element, "sidebar-frame", { "data-collapsed": flagged(options.collapsed) });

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
export const SidebarItem = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-sidebar-item": "" });

/** @stability experimental */
export const SidebarLabel = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-label");

/** @stability experimental */
export const SidebarInset = <Out>(element: Attributed<Out>): Out =>
  styled(element, "sidebar-inset");

/** @hime5 plover.design-system.sidebar.width-variable */
const WIDTH_VARIABLE = "--ds-sidebar-width";

/** @stability experimental */
export const sizeSidebar = (node: HTMLElement, width: number): void => {
  node.ownerDocument.documentElement.style.setProperty(WIDTH_VARIABLE, `${String(width)}px`);
};
