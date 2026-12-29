import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { Option, Predicate, pipe } from "effect";

import { flagged, styled } from "#/mark-element/index.ts";
import type { Attributed, Edge, Size } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.plot-inset
 * @stability experimental
 */
export type PlotInset = Readonly<{ top: number; right: number; bottom: number; left: number }>;

/**
 * @hime5 plover.design-system.plot-corner
 * @stability experimental
 */
export type PlotCorner = Readonly<{ x: Edge; y: Extract<keyof PlotInset, "top" | "bottom"> }>;

const px = (value: number): string => `${String(value)}px`;

const heightStyle = (height: number | undefined): string | undefined =>
  pipe(
    Option.fromUndefinedOr(height),
    Option.map((value) => `--plot-height: ${px(value)}`),
    Option.getOrUndefined,
  );

/** @stability experimental */
export const Plot = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ height?: number | undefined }> = {},
): Out =>
  styled(element, "plot", {
    "data-fixed": flagged(Predicate.isNotUndefined(options.height)),
    style: heightStyle(options.height),
  });

/** @stability experimental */
export const PlotArea = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ inset: PlotInset; overlay?: boolean }>,
): Out =>
  styled(element, "plot-area", {
    "data-overlay": flagged(options.overlay),
    style: `--plot-top: ${px(options.inset.top)}; --plot-right: ${px(options.inset.right)}; --plot-bottom: ${px(options.inset.bottom)}; --plot-left: ${px(options.inset.left)}`,
  });

/** @stability experimental */
export const PlotNote = <Out>(element: Attributed<Out>, corner: PlotCorner): Out =>
  styled(element, "plot-note", { "data-x": corner.x, "data-y": corner.y });

/**
 * @hime5 plover.design-system.mark-shape
 * @stability experimental
 */
export type MarkShape = "fill" | "stroke";

/** @stability experimental */
export const Mark = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone: RegisteredTone; shape?: MarkShape }>,
): Out =>
  styled(element, "mark", { "data-tone": options.tone, "data-shape": options.shape ?? "fill" });

/**
 * @hime5 plover.design-system.plot-box
 * @stability experimental
 */
export type PlotBox = Readonly<{ width: number; height: number; inset: PlotInset }>;

/** @hime5 plover.design-system.percent */
const PERCENT = 100;

const share = (part: number, whole: number): string => `${String((part / whole) * PERCENT)}%`;

const boxStyle = (box: PlotBox | undefined): string | undefined =>
  pipe(
    Option.fromUndefinedOr(box),
    Option.map(
      ({ width, height, inset }) =>
        `--plot-top: ${share(inset.top, height)}; --plot-right: ${share(inset.right, width)}; --plot-bottom: ${share(inset.bottom, height)}; --plot-left: ${share(inset.left, width)}`,
    ),
    Option.getOrUndefined,
  );

/** @stability experimental */
export const PlotColumns = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ box?: PlotBox | undefined }> = {},
): Out => styled(element, "plot-columns", { style: boxStyle(options.box) });

/** @stability experimental */
export const PlotColumn = <Out>(element: Attributed<Out>, label: string): Out =>
  styled(element, "plot-column", { tabindex: "0", role: "img", "aria-label": label });

/** @stability experimental */
export const PlotTip = <Out>(element: Attributed<Out>): Out =>
  styled(element, "plot-tip", { "aria-hidden": "true" });

/** @stability experimental */
export const PlotLabel = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ strong?: boolean | undefined; halo?: boolean | undefined }> = {},
): Out =>
  styled(element, "plot-label", {
    "data-strong": flagged(options.strong),
    "data-halo": flagged(options.halo),
  });

/** @stability experimental */
export const PlotRule = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ faint?: boolean | undefined }> = {},
): Out => styled(element, "plot-rule", { "data-faint": flagged(options.faint) });

/** @stability experimental */
export const PlotFrame = <Out>(element: Attributed<Out>): Out => styled(element, "plot-frame");

/** @stability experimental */
export const PlotCanvas = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ min?: Size }> = {},
): Out => styled(element, "plot-canvas", { "data-min": options.min });
