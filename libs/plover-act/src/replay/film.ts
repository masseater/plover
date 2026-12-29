import { Array as Arr, Effect, Option, Schema, pipe } from "effect";

import { NONE, ONE, indices } from "#/arithmetic.ts";
import type { Part, Problem, Shot } from "#/take.ts";

import { attributesOf, castOf, drawingOf, labelOf } from "./cast.ts";
import type { Actor } from "./cast.ts";
import { cameraOf } from "./frames.ts";
import type { Frame } from "./frames.ts";
import type { PaintReader } from "./paint.ts";
import { shotOf, textsOf } from "./shots.ts";
import type { Theater } from "./theater.ts";

/**
 * @hime5 plover.plover-act.replay.film.film
 * @internal
 */
export interface Film {
  readonly parts: readonly Part[];
  readonly shots: readonly Shot[];
  readonly problems: readonly Problem[];
}

/** @hime5 plover.plover-act.replay.film.drawing-gap */
const DRAWING_GAP = 24;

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
    Arr.filter(() => drawn.size > ONE),
  );

const reeled = (
  theater: Theater,
  {
    actors,
    paint,
    steps,
  }: Readonly<{ actors: readonly Actor[]; paint: PaintReader; steps: number }>,
): Effect.Effect<Readonly<{ frames: readonly Frame[]; drawn: ReadonlySet<string> }>> =>
  Effect.gen(function* reel() {
    const shoot = yield* cameraOf({ stage: theater.stage, actors, paint });
    yield* theater.start;
    const drawn = new Set<string>();
    const frames = yield* Effect.forEach(
      indices(steps + ONE),
      (order) =>
        theater.seek(order / steps).pipe(
          Effect.map(() => {
            if (order % DRAWING_GAP === NONE) {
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
export const filmOf = (
  theater: Theater,
  { paint, steps }: Readonly<{ paint: PaintReader; steps: number }>,
): Effect.Effect<Film> =>
  Effect.gen(function* film() {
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
