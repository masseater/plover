import type { RegisteredTone } from "@r_masseater/plover-model/app-definition";
import { Array as Arr, Option, pipe } from "effect";

import { flagged, styled, trait } from "#/mark-element/index.ts";
import type { Attributed } from "#/mark-element/index.ts";

/**
 * @hime5 plover.design-system.row-track
 * @stability experimental
 */
export type RowTrack = "fit" | "fill";

/** @hime5 plover.design-system.indents */
const INDENTS = { 0: true, 1: true, 2: true, 3: true, 4: true, 5: true, 6: true, 7: true } as const;

/** @stability experimental */
export type IndentLevel = keyof typeof INDENTS;

/** @hime5 plover.design-system.shallowest-step */
const SHALLOWEST = 0;

/** @hime5 plover.design-system.deepest-indent */
const DEEPEST: IndentLevel = 7;

const within =
  <Step extends number>(last: Step) =>
  (step: number): step is Step =>
    Number.isInteger(step) && step >= SHALLOWEST && step <= last;

const clampTo =
  <Step extends number>(last: Step) =>
  (step: number): Step => {
    const clamped = Math.max(SHALLOWEST, Math.min(Math.trunc(step), last));
    if (within(last)(clamped)) {
      return clamped;
    }
    return last;
  };

/** @stability experimental */
export const indentOf = (depth: number): IndentLevel => clampTo<IndentLevel>(DEEPEST)(depth);

/** @hime5 plover.design-system.row-tracks */
const TRACKS: Readonly<Record<RowTrack, string>> = {
  fit: "max-content",
  fill: "minmax(0, 1fr)",
};

/** @stability experimental */
export const Highlight = <Out>(
  element: Attributed<Out>,
  options: Readonly<{
    tone?: RegisteredTone | undefined;
    strong?: boolean | undefined;
    dashed?: boolean | undefined;
    marker?: boolean | undefined;
  }>,
): Out =>
  trait(element, {
    "data-highlight": "",
    "data-tone": options.tone,
    "data-highlight-strong": flagged(options.strong),
    "data-highlight-dashed": flagged(options.dashed),
    "data-highlight-marker": flagged(options.marker),
  });

/** @hime5 plover.design-system.pulse-steps */
const PULSE_STEPS = { 0: true, 1: true, 2: true, 3: true, 4: true } as const;

/** @stability experimental */
export type PulseStep = keyof typeof PULSE_STEPS;

/** @hime5 plover.design-system.last-pulse */
const LAST_PULSE: PulseStep = 4;

/** @stability experimental */
export const pulseStepOf = (step: number): PulseStep => clampTo<PulseStep>(LAST_PULSE)(step);

const stepText = (step: PulseStep | undefined): string =>
  pipe(
    Option.fromUndefinedOr(step),
    Option.map(String),
    Option.getOrElse(() => ""),
  );

/** @stability experimental */
export const Pulse = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ step?: PulseStep | undefined }> = {},
): Out => trait(element, { "data-pulse": stepText(options.step) });

/** @stability experimental */
export const Indent = <Out>(element: Attributed<Out>, level: IndentLevel): Out =>
  trait(element, { "data-indent": String(level) });

/** @stability experimental */
export const Rows = <Out>(
  element: Attributed<Out>,
  options: Readonly<{ columns: readonly RowTrack[] }>,
): Out =>
  styled(element, "rows", {
    style: `--rows: ${pipe(
      options.columns,
      Arr.map((track) => TRACKS[track]),
      Arr.join(" "),
    )}`,
  });

/** @stability experimental */
export const TextOverlay = <Out>(element: Attributed<Out>): Out => styled(element, "text-overlay");
