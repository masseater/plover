import { flagged, styled } from "#/mark-element/index.ts";
import type { Attributed, Size } from "#/mark-element/index.ts";

import type { PageWidth } from "./layout.ts";

/**
 * @hime5 plover.design-system.marquee-speed
 * @stability experimental
 */
export type MarqueeSpeed = "slow" | "normal" | "fast";

/** @stability experimental */
export const Marquee = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ speed?: MarqueeSpeed | undefined; paused?: boolean | undefined }> = {},
): Out =>
  styled(element, "marquee", {
    "data-speed": options.speed ?? "normal",
    "data-paused": flagged(options.paused),
  });

/** @stability experimental */
export const Rail = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ item?: Size | "fit" | undefined }> = {},
): Out => styled(element, "rail", { "data-item": options.item ?? "md" });

/** @stability experimental */
export const Band = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ width?: PageWidth | undefined; edge?: "start" | "end" | undefined }> = {},
): Out =>
  styled(element, "band", {
    "data-width": options.width ?? "xl",
    "data-edge": options.edge ?? "end",
  });

/** @stability experimental */
export const Layers = <Out>(element: Attributed<Out>): Out => styled(element, "layers");
