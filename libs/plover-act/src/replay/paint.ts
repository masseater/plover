import { Array as Arr, Record as Rec, String as Str, pipe } from "effect";

import { swapped } from "#/swapped/index.ts";
import type { Look } from "#/take/index.ts";

import { READ } from "./properties.ts";

/** @hime5 plover.plover-act.replay.paint.other-color */
const OTHER_COLOR = /\b(?:oklch|rgba?|color|lab|lch|hsla?|color-mix)\([^()]*\)/gu;

/**
 * @hime5 plover.plover-act.replay.paint.reader
 * @internal
 */
export interface PaintReader {
  readonly color: (text: string) => string;
  readonly look: (style: CSSStyleDeclaration) => Look;
}

/** @internal */
export const paintReader = (document: Document): PaintReader => {
  const probe = document.createElement("i");
  document.body.append(probe);
  const known = new Map<string, string>();
  const inOklab = (color: string): string =>
    known.getOrInsertComputed(color, () => {
      probe.style.color = `color-mix(in oklab, ${color}, ${color})`;
      return getComputedStyle(probe).color;
    });
  const { origin } = document.location;
  const color = (text: string): string =>
    pipe(text, swapped(OTHER_COLOR, inOklab), Str.replaceAll(origin, ""));
  return {
    color,
    look: (style) =>
      pipe(
        READ,
        Arr.map((name) => [name, color(style.getPropertyValue(name))] as const),
        Rec.fromEntries,
      ),
  };
};
