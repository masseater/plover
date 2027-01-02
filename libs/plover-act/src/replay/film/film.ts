import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { NO_REMAINDER, ONLY_ENTRY, PLACE_STEP, indices } from "#/arithmetic/index.ts";
import type { PaintReader } from "#/replay/paint.ts";
import type { Theater } from "#/replay/theater/index.ts";
import type { Film, Part, Problem } from "#/take/index.ts";

import { attributesOf, castOf, drawingOf, labelOf } from "./cast.ts";
import type { Actor } from "./cast.ts";
import { cameraOf } from "./frames.ts";
import type { Frame } from "./frames.ts";
import { shotOf, textsOf } from "./shots.ts";

/** @hime5 plover.plover-act.replay.film.drawing-gap */
const DRAWING_GAP = 5;

const naturalSize = (element: Element): Readonly<Record<string, string>> => {
  if (element instanceof HTMLImageElement) {
    return { width: String(element.naturalWidth), height: String(element.naturalHeight) };
  }
  return {};
};

const drawnIn = ({ kind, element }: Actor, paint: PaintReader): Part["drawing"] => {
  if (kind === "drawing") {
    return [drawingOf(element, paint)];
  }
  return [];
};

const partOf =
  (frames: readonly Frame[], paint: PaintReader) =>
  (actor: Actor, order: number): Part => {
    const { kind, element, parent } = actor;
    const own = { kind, parent, texts: textsOf(frames, order), drawing: drawnIn(actor, paint) };
    if (kind === "text") {
      return { ...own, tag: "span", label: labelOf(element), attrs: {} };
    }
    return {
      ...own,
      tag: element.localName,
      label: labelOf(element),
      attrs: { ...naturalSize(element), ...attributesOf(element) },
    };
  };

const encoded = Schema.encodeUnknownOption(Schema.fromJsonString(Schema.Unknown));

const jsonOf = (value: unknown): string => Option.getOrElse(encoded(value), () => "");

const drawingsIn = (actors: readonly Actor[], paint: PaintReader): string =>
  jsonOf(
    pipe(
      actors,
      Arr.flatMap((actor) => drawnIn(actor, paint)),
    ),
  );

const isElement = (node: Node): node is Element => node instanceof Element;

const movedElements = (records: readonly MutationRecord[]): readonly Problem[] =>
  pipe(
    records,
    Arr.filter(({ addedNodes, removedNodes }) =>
      pipe([...addedNodes, ...removedNodes], Arr.some(isElement)),
    ),
    Arr.flatMap(({ target }) => Option.toArray(Option.liftPredicate(target, isElement))),
    Arr.map((target) => ({
      part: labelOf(target),
      what: "play adds or removes elements. Put every element in view and switch its visibility instead",
    })),
  );

const movedDrawings = (drawn: ReadonlySet<string>): readonly Problem[] =>
  pipe(
    [
      {
        part: "svg",
        what: "Something inside this svg moves, and only whole elements can move. Animate an element around the svg, or split the drawing into several svg elements",
      },
    ],
    Arr.filter(() => drawn.size > ONLY_ENTRY),
  );

const reeled = Effect.fnUntraced(function* reeled(
  theater: Theater,
  {
    actors,
    paint,
    steps,
  }: Readonly<{ actors: readonly Actor[]; paint: PaintReader; steps: number }>,
): Effect.fn.Return<Readonly<{ frames: readonly Frame[]; drawn: ReadonlySet<string> }>> {
  const shoot = cameraOf({ stage: theater.stage, actors, paint });
  yield* theater.start;
  const drawn = new Set<string>();
  const frames = yield* Effect.forEach(
    indices(steps + PLACE_STEP),
    (order) =>
      theater.seek(order / steps).pipe(
        Effect.map(() => {
          if (order % DRAWING_GAP === NO_REMAINDER) {
            drawn.add(drawingsIn(actors, paint));
          }
          return shoot();
        }),
      ),
    { concurrency: 1 },
  );
  return { frames, drawn };
});

/** @internal */
export const filmOf = Effect.fnUntraced(function* filmOf(
  theater: Theater,
  { paint, steps }: Readonly<{ paint: PaintReader; steps: number }>,
): Effect.fn.Return<Film> {
  const actors = castOf(theater.stage);
  const records: MutationRecord[] = [];
  const watcher = new MutationObserver((found) => {
    records.push(...found);
  });
  watcher.observe(theater.stage, { childList: true, subtree: true });
  const { frames, drawn } = yield* reeled(theater, { actors, paint, steps });
  records.push(...watcher.takeRecords());
  return {
    parts: pipe(actors, Arr.map(partOf(frames, paint))),
    shots: pipe(
      actors,
      Arr.map((_actor, order) => shotOf(frames, order)),
    ),
    problems: [...movedElements(records), ...movedDrawings(drawn)],
  };
});
