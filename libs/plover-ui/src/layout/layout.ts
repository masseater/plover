import type { RegisteredSeries, RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { Predicate } from "effect";
import type { Html } from "effect/ui/html";

import { flagged, numberText, shownWhen, styled, trait } from "#/mark-element/index.ts";
import type {
  Align,
  Attributed,
  Edge,
  Justify,
  Size,
  Space,
  HtmlElement,
} from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.page-width
 * @stability experimental
 */
export type PageWidth = "sm" | "md" | "lg" | "xl" | "full";

/** @stability experimental */
export const Page = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ width?: PageWidth; gap?: Space; padding?: Space }> = {},
): Out =>
  styled(element, "page", {
    "data-width": options.width ?? "lg",
    "data-gap": options.gap,
    "data-padding": options.padding,
  });

/** @hime5 plover.design-system.main-id */
const MAIN_ID = "main";

/** @stability experimental */
export const MainRegion = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "main"> =>
  html.main.attrs({ id: MAIN_ID, tabindex: "-1" });

/** @stability experimental */
export const Main = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ width?: PageWidth; gap?: Space; padding?: Space }> = {},
): HtmlElement<Msg, "main"> => Page(MainRegion(html), options);

/** @stability experimental */
export const Stack = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ gap?: Space; align?: Align; padding?: Space }> = {},
): Out =>
  styled(element, "stack", {
    "data-gap": options.gap,
    "data-align": options.align,
    "data-padding": options.padding,
  });

/** @stability experimental */
export const Cluster = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    gap?: Space;
    align?: Align;
    justify?: Justify;
    nowrap?: boolean;
    reverse?: boolean;
    padding?: Space;
  }> = {},
): Out =>
  styled(element, "cluster", {
    "data-reverse": flagged(options.reverse),
    "data-padding": options.padding,
    "data-gap": options.gap,
    "data-align": options.align,
    "data-justify": options.justify,
    "data-nowrap": flagged(options.nowrap),
  });

/** @hime5 plover.design-system.grid-columns */
const COLUMNS = { 2: true, 3: true, 4: true, 6: true } as const;

/** @stability experimental */
export type GridColumns = keyof typeof COLUMNS;

/** @hime5 plover.design-system.skeleton-lines */
const LINES = { 1: true, 2: true, 3: true } as const;

/** @stability experimental */
export type SkeletonLines = keyof typeof LINES;

const columnsText = numberText;

const linesText = numberText;

/** @stability experimental */
export const Grid = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    gap?: Space;
    min?: Size;
    columns?: GridColumns;
    ruled?: boolean;
    align?: Extract<Align, "center">;
  }> = {},
): Out =>
  styled(element, "grid", {
    "data-align": options.align,
    "data-gap": options.gap,
    "data-ruled": flagged(options.ruled),
    "data-min": shownWhen(Predicate.isUndefined(options.columns), options.min ?? "md"),
    "data-columns": columnsText(options.columns),
  });

/** @stability experimental */
export const Split = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ gap?: Space; side?: Edge; width?: Size }> = {},
): Out =>
  styled(element, "split", {
    "data-gap": options.gap,
    "data-side": options.side ?? "start",
    "data-width": options.width ?? "md",
  });

/** @stability experimental */
export const Surface = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    tone?: RegisteredTone;
    padding?: Space;
    gap?: Space;
    glass?: boolean;
    flat?: boolean;
  }> = {},
): Out =>
  trait(element, {
    "data-surface": "",
    "data-tone": options.tone ?? "card",
    "data-glass": flagged(options.glass),
    "data-flat": flagged(options.flat),
    "data-padding": options.padding,
    "data-gap": options.gap,
  });

/** @stability experimental */
export const SurfaceBar = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone }> = {},
): Out => styled(element, "surface-bar", { "data-tone": options.tone ?? "muted" });

/** @stability experimental */
export const Section = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ gap?: Space }> = {},
): Out => styled(element, "section", { "data-gap": options.gap });

/** @stability experimental */
export const Text = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    size?: Size | undefined;
    tone?: RegisteredTone | undefined;
    quiet?: boolean | undefined;
    bold?: boolean | undefined;
    mono?: boolean | undefined;
    numeric?: boolean | undefined;
    align?: "start" | "center" | "end" | undefined;
    truncate?: boolean | undefined;
    preserve?: boolean | undefined;
    struck?: boolean | undefined;
    display?: boolean | undefined;
    caps?: boolean | undefined;
    lines?: SkeletonLines | undefined;
  }> = {},
): Out =>
  trait(element, {
    "data-text": "",
    "data-text-size": options.size,
    "data-tone": options.tone,
    "data-text-quiet": flagged(options.quiet),
    "data-text-bold": flagged(options.bold),
    "data-text-mono": flagged(options.mono),
    "data-text-numeric": flagged(options.numeric),
    "data-text-align": options.align,
    "data-text-truncate": flagged(options.truncate),
    "data-text-preserve": flagged(options.preserve),
    "data-text-struck": flagged(options.struck),
    "data-text-display": flagged(options.display),
    "data-text-caps": flagged(options.caps),
    "data-text-lines": linesText(options.lines),
  });

/**
 * @hime5 plover.design-system.badge-shape
 * @stability experimental
 */
export type BadgeShape = "tag" | "square" | "chip" | "pill" | "edged" | "round";

/** @stability experimental */
export const Badge = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone; outline?: boolean; shape?: BadgeShape }> = {},
): Out =>
  styled(element, "badge", {
    "data-shape": options.shape,
    "data-tone": options.tone ?? "secondary",
    "data-outline": flagged(options.outline),
  });

/** @stability experimental */
export const Code = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ tone?: RegisteredTone }> = {},
): Out => styled(element, "code", { "data-tone": options.tone });

/** @stability experimental */
export const Series = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ series: RegisteredSeries; shape?: "swatch" | "bar" | "fill" | "stroke" }>,
): Out =>
  styled(element, "series", {
    "data-series": options.series,
    "data-shape": options.shape ?? "fill",
  });

/** @stability experimental */
export const Skeleton = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ lines?: SkeletonLines }> = {},
): Out =>
  styled(element, "skeleton", {
    "data-lines": linesText(options.lines),
    "aria-busy": "true",
  });

/** @stability experimental */
export const VisuallyHidden = <Out>(element: Attributed<Out>): Out =>
  trait(element, { "data-visually-hidden": "" });
