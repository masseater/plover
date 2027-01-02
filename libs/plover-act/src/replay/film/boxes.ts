import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Box } from "#/take/index.ts";

import type { Actor } from "./cast.ts";

/** @hime5 plover.plover-act.replay.boxes.place */
interface Place extends Box {
  readonly left: number;
  readonly top: number;
}

/** @hime5 plover.plover-act.replay.boxes.upright */
const UPRIGHT = "vertical";

const linesIn = (element: Element, range: Range): number => {
  const upright = Str.startsWith(UPRIGHT)(getComputedStyle(element).writingMode);
  const places = pipe(
    [...range.getClientRects()],
    Arr.map(({ top, right }) => {
      if (upright) {
        return Math.round(right);
      }
      return Math.round(top);
    }),
  );
  return new Set(places).size;
};

const rectOf = ({ element, words }: Actor): Readonly<{ rect: DOMRect; lines: number }> =>
  Option.match(words, {
    onNone: () => ({ rect: element.getBoundingClientRect(), lines: 0 }),
    onSome: ({ range }) => {
      const found = range();
      return { rect: found.getBoundingClientRect(), lines: linesIn(element, found) };
    },
  });

/** @internal */
export const boxesOf = (stage: Element, actors: readonly Actor[]): readonly Box[] => {
  const top = stage.getBoundingClientRect();
  const places: Place[] = [];
  for (const actor of actors) {
    const { rect, lines } = rectOf(actor);
    const from = places[actor.parent] ?? top;
    places.push({
      left: rect.left,
      top: rect.top,
      inline: rect.left - from.left,
      block: rect.top - from.top,
      width: rect.width,
      height: rect.height,
      lines,
    });
  }
  return pipe(
    places,
    Arr.map(({ inline, block, width, height, lines }) => ({ inline, block, width, height, lines })),
  );
};
