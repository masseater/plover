import type { LocalizedText } from "@r_masseater/plover-model/i18n/index.ts";
import type { Html } from "effect/ui/html";

import { numberText, styled } from "./attributed.ts";
import type { Attributed } from "./attributed.ts";
import type { HtmlElement } from "./element.ts";

/**
 * @hime5 plover.design-system.diagram-box
 * @stability experimental
 */
export type DiagramBox = Readonly<{ x: number; y: number; width: number; height: number }>;

/**
 * @hime5 plover.design-system.diagram-state
 * @stability experimental
 */
export const DiagramStates = { ok: "ok", failed: "failed" } as const;

/** @stability experimental */
export const diagramStates = (): typeof DiagramStates => DiagramStates;

/** @stability experimental */
export type DiagramState = (typeof DiagramStates)[keyof typeof DiagramStates];

const placed = (box: DiagramBox): string =>
  `--x: ${String(box.x)}; --y: ${String(box.y)}; --w: ${String(box.width)}; --h: ${String(box.height)}`;

const delayed = (delay: number): string => `--diagram-delay: ${String(delay)}ms`;

/** @stability experimental */
export const Diagram = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ width: number; height: number; cell?: number }>,
): Out =>
  styled(element, "diagram", {
    "data-cell": numberText(options.cell),
    style: `--diagram-width: ${String(options.width)}; --diagram-height: ${String(options.height)}; --diagram-cell: ${String(options.cell ?? options.width)}`,
  });

/** @stability experimental */
export const DiagramGroup = <Out>(element: Attributed<Out>, at: DiagramBox): Out =>
  styled(element, "diagram-group", { style: placed(at) });

/** @stability experimental */
export const DiagramNode = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ at: DiagramBox; state: DiagramState; delay: number; label: LocalizedText }>,
): HtmlElement<Msg, "button"> =>
  styled(html.button, "diagram-node", {
    type: "button",
    "aria-label": options.label,
    "data-state": options.state,
    style: `${placed(options.at)}; ${delayed(options.delay)}`,
  });

/** @stability experimental */
export const DiagramEdges = <Out>(element: Attributed<Out>): Out =>
  styled(element, "diagram-edges", { "aria-hidden": "true" });

/** @stability experimental */
export const DiagramEdge = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ state: DiagramState; delay: number }>,
): Out =>
  styled(element, "diagram-edge", { "data-state": options.state, style: delayed(options.delay) });

/** @stability experimental */
export const DiagramEdgeLabel = <Out>(element: Attributed<Out>): Out =>
  styled(element, "diagram-edge-label");

/** @stability experimental */
export const DiagramArrow = <Out>(element: Attributed<Out>): Out =>
  styled(element, "diagram-arrow");
