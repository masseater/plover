import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";

import { flagged, styled } from "#/mark-element/index.ts";
import type { Attributed, Edge } from "#/mark-element/index.ts";

/** @stability experimental */
export const TopBar = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ slim?: boolean; tone?: RegisteredTone }> = {},
): Out =>
  styled(element, "top-bar", { "data-slim": flagged(options.slim), "data-tone": options.tone });

/** @stability experimental */
export const BottomBar = <Out>(element: Attributed<Out>): Out => styled(element, "bottom-bar");

/** @stability experimental */
export const PageFooter = <Out>(element: Attributed<Out>): Out => styled(element, "page-footer");

/** @stability experimental */
export const CurrentMark = <Out>(element: Attributed<Out>): Out =>
  styled(element, "current-mark", { "aria-hidden": "true" });

/** @stability experimental */
export const Reading = <Out>(element: Attributed<Out>): Out => styled(element, "reading");

/** @stability experimental */
export const ReadingTitle = <Out>(element: Attributed<Out>): Out =>
  styled(element, "reading-title");

/** @stability experimental */
export const ReadingAside = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ side: Edge }>,
): Out => styled(element, "reading-aside", { "data-side": options.side });

/** @stability experimental */
export const TitleBar = <Out>(element: Attributed<Out>): Out =>
  styled(element, "title-bar", { "aria-hidden": "true" });

/** @stability experimental */
export const Gutter = <Out>(element: Attributed<Out>): Out => styled(element, "gutter");

/** @stability experimental */
export const GutterSide = <Out>(element: Attributed<Out>): Out => styled(element, "gutter-side");
