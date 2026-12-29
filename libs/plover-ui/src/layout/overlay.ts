import { flagged, styled, trait } from "#/mark-element/index.ts";
import type { Attributed, Size } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.overlay-place
 * @stability experimental
 */
export type OverlayPlace =
  | "fill"
  | "top"
  | "top-start"
  | "top-end"
  | "bottom"
  | "bottom-start"
  | "bottom-end";

/**
 * @hime5 plover.design-system.frame-ratio
 * @stability experimental
 */
export type FrameRatio = "video" | "square" | "wide" | "page";

/** @stability experimental */
export const Fullscreen = <Out>(element: Attributed<Out>): Out => styled(element, "fullscreen");

/** @stability experimental */
export const Overlay = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    at: OverlayPlace;
    width?: Size | undefined;
    fixed?: boolean | undefined;
    scrim?: boolean | undefined;
  }>,
): Out =>
  trait(element, {
    "data-overlay-at": options.at,
    "data-overlay-width": options.width,
    "data-overlay-fixed": flagged(options.fixed),
    "data-overlay-scrim": flagged(options.scrim),
  });

/** @stability experimental */
export const Pannable = <Out>(element: Attributed<Out>): Out => styled(element, "pannable");

/** @stability experimental */
export const Frame = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ ratio?: FrameRatio }> = {},
): Out => styled(element, "frame", { "data-ratio": options.ratio ?? "video" });
