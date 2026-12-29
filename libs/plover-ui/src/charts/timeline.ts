import { flagged, styled, trait } from "#/mark-element/index.ts";
import type { Attributed } from "#/mark-element/index.ts";

/** @stability experimental */
export const Timeline = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ label: string }>,
): Out =>
  styled(element, "timeline", { role: "group", tabindex: "0", "aria-label": options.label });

/** @stability experimental */
export const TimelineBody = <Out>(element: Attributed<Out>): Out =>
  styled(element, "timeline-body");

/** @stability experimental */
export const TimelineHeads = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ wide?: boolean | undefined }> = {},
): Out => styled(element, "timeline-heads", { "data-wide": flagged(options.wide) });

/** @stability experimental */
export const TimelineHead = <Out>(element: Attributed<Out>): Out =>
  styled(element, "timeline-head");

/** @stability experimental */
export const TimelineLanes = <Out>(element: Attributed<Out>): Out =>
  styled(element, "timeline-lanes");

/** @stability experimental */
export const Playhead = <Out>(element: Attributed<Out>): Out =>
  styled(element, "playhead", { "aria-hidden": "true" });

/** @stability experimental */
export const Indicator = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-slot": "series", "data-shape": "indicator", "aria-hidden": "true" });

/** @stability experimental */
export const Swatch = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-slot": "series", "data-shape": "swatch", "aria-hidden": "true" });

/** @stability experimental */
export const SeriesText = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-slot": "series" });
