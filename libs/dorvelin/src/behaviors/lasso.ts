import { Effect, Array as Arr, Boolean as Bool, MutableRef, Option, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { KEY } from "#/keys.ts";
import { HALVES, ONLY_ENTRY, PLACE_STEP } from "#/numbers.ts";
import { ownGestures } from "#/own-gestures.ts";

import { Point, placeAt } from "./area.ts";
import type { AnyPoint } from "./area.ts";
import { markedBy } from "./connect.ts";
import { Phase, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.parity */
const PARITY = 2;

/** @hime5 dorvelin.behaviors.lasso-item */
const LASSO_ITEM = "data-lasso-item";

/**
 * @hime5 dorvelin.behaviors.lasso
 * @stability experimental
 */
export const Lasso = Schema.Struct({
  phase: Phase,
  points: Schema.Array(Point),
  picked: Schema.Array(Schema.String),
  adding: Schema.Boolean,
});

/** @stability experimental */
export const lassoSchema = (): typeof Lasso => Lasso;

/** @stability experimental */
export const insidePolygon = (points: readonly AnyPoint[], { x, y }: AnyPoint): boolean => {
  const crossings = pipe(
    points,
    Arr.map((from, index) => {
      const to = pipe(
        Arr.get(points, (index + PLACE_STEP) % Arr.length(points)),
        Option.getOrElse(() => from),
      );
      const spans = from.y > y !== to.y > y;
      return spans && x < ((to.x - from.x) * (y - from.y)) / (to.y - from.y) + from.x;
    }),
    Arr.filter(Boolean),
  );
  return Arr.length(crossings) % PARITY === ONLY_ENTRY;
};

const boxed = (from: AnyPoint, to: AnyPoint): readonly AnyPoint[] => [
  from,
  { x: to.x, y: from.y },
  to,
  { x: from.x, y: to.y },
];

const itemsUnder = (node: HTMLElement): readonly (readonly [string, AnyPoint])[] =>
  pipe(
    Arr.fromIterable(node.querySelectorAll(`[${LASSO_ITEM}]`)),
    Arr.map((item) => {
      const rect = item.getBoundingClientRect();
      const middle = { x: rect.left + rect.width / HALVES, y: rect.top + rect.height / HALVES };
      return [item.getAttribute(LASSO_ITEM) ?? "", placeAt(node, middle)] as const;
    }),
  );

const pickedBy = (node: HTMLElement, points: readonly AnyPoint[]): readonly string[] =>
  pipe(
    itemsUnder(node),
    Arr.filter(([, middle]) => insidePolygon(points, middle)),
    Arr.map(([value]) => value),
  );

/** @stability experimental */
export const TrackLasso = behavior<typeof Lasso.Type>()(
  "DorvelinTrackLasso",
  { shape: Schema.optional(Schema.Literals(["box", "free"])) },
  (attached) =>
    Effect.gen(function* attach() {
      const { node, signal, latest, tell } = attached;
      yield* ownGestures(node);
      const path = MutableRef.make<readonly AnyPoint[]>([]);
      yield* trackPull(node, {
        signal,
        accepts: ({ target }) => Option.isNone(markedBy(target, LASSO_ITEM)),
        pulled: ({ phase, dx, dy, x, y, event }) => {
          const now = placeAt(node, { x, y });
          const from = { x: now.x - dx, y: now.y - dy };
          if (phase === "start") {
            MutableRef.set(path, [from]);
          }
          MutableRef.update(path, Arr.append(now));
          const points = Bool.match(latest().shape === "free", {
            onTrue: () => MutableRef.get(path),
            onFalse: () => boxed(from, now),
          });
          const adding = event instanceof PointerEvent && event.shiftKey;
          tell({ phase, points, picked: pickedBy(node, points), adding });
        },
      });
      const pick = (picked: readonly string[]): void => {
        tell({ phase: "end", points: [], picked, adding: false });
      };
      node.addEventListener(
        "keydown",
        (event) => {
          if (event.key === KEY.Escape) {
            pick([]);
          }
          if (event.key === "a" && (event.ctrlKey || event.metaKey)) {
            event.preventDefault();
            const all = pipe(
              itemsUnder(node),
              Arr.map(([value]) => value),
            );
            pick(all);
          }
        },
        { signal },
      );
    }),
);
