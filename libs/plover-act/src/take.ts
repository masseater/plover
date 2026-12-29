import type { ActNode } from "@r_masseater/plover-ui/design-system/index.ts";

/**
 * @hime5 plover.plover-act.take.box
 * @internal
 */
export interface Box {
  readonly inline: number;
  readonly block: number;
  readonly width: number;
  readonly height: number;
  readonly lines: number;
}

/**
 * @hime5 plover.plover-act.take.look
 * @internal
 */
export type Look = Readonly<Record<string, string>>;

/**
 * @hime5 plover.plover-act.take.motion
 * @internal
 */
export interface Motion {
  readonly inline: readonly number[];
  readonly block: readonly number[];
  readonly turn: readonly number[];
  readonly across: readonly number[];
  readonly down: readonly number[];
}

/**
 * @hime5 plover.plover-act.take.shot
 * @internal
 */
export interface Shot {
  readonly seen: boolean;
  readonly boxes: readonly Box[];
  readonly drifts: boolean;
  readonly skewed: boolean;
  readonly origin: readonly [number, number];
  readonly look: Look;
  readonly changes: Readonly<Record<string, readonly string[]>>;
  readonly motion: Motion;
  readonly wording: readonly number[];
}

/**
 * @hime5 plover.plover-act.take.part
 * @internal
 */
export interface Part {
  readonly kind: "box" | "text" | "image" | "drawing";
  readonly parent: number;
  readonly tag: string;
  readonly label: string;
  readonly attrs: Readonly<Record<string, string>>;
  readonly texts: readonly string[];
  readonly drawing: readonly ActNode[];
}

/**
 * @hime5 plover.plover-act.take.problem
 * @internal
 */
export interface Problem {
  readonly part: string;
  readonly what: string;
}

/**
 * @hime5 plover.plover-act.take.film
 * @internal
 */
export interface Film {
  readonly parts: readonly Part[];
  readonly shots: readonly Shot[];
  readonly problems: readonly Problem[];
}

/**
 * @hime5 plover.plover-act.take.take
 * @internal
 */
export interface Take extends Film {
  readonly width: number;
  readonly height: number;
  readonly palette: Readonly<Record<string, string>>;
  readonly fonts: Readonly<Record<string, string>>;
  readonly holds: Readonly<Record<string, boolean>>;
}

/**
 * @hime5 plover.plover-act.take.shown
 * @internal
 */
export const SHOWN = "shown";

/**
 * @hime5 plover.plover-act.take.yes
 * @internal
 */
export const YES = "yes";

/**
 * @hime5 plover.plover-act.take.no
 * @internal
 */
export const NO = "no";

/**
 * @hime5 plover.plover-act.take.empty-box
 * @internal
 */
export const EMPTY_BOX: Box = { inline: 0, block: 0, width: 0, height: 0, lines: 0 };
