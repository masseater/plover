import { Effect, Array as Arr, Option, Predicate, Schema, pipe } from "effect";

import { behavior } from "#/behavior.ts";
import { FULL_SHARE, PLACE_STEP, SINGLE_UNIT } from "#/numbers.ts";

import { Phase, trackPull } from "./drag.ts";

/** @hime5 dorvelin.behaviors.tree-row-attribute */
const ROW = "data-tree-row";

/**
 * @hime5 dorvelin.behaviors.drop-place
 * @stability experimental
 */
export const DropPlace = Schema.Enum({
  before: "before",
  inside: "inside",
  after: "after",
} as const);

/** @stability experimental */
export const dropPlaceSchema = (): typeof DropPlace => DropPlace;

/** @stability experimental */
export type Place = typeof DropPlace.Type;

/**
 * @hime5 dorvelin.behaviors.row-move
 * @stability experimental
 */
export const RowMove = Schema.Struct({
  phase: Phase,
  id: Schema.String,
  target: Schema.NullOr(Schema.String),
  place: DropPlace,
});

/** @stability experimental */
export const rowMoveSchema = (): typeof RowMove => RowMove;

/** @stability experimental */
export type AnyMove = typeof RowMove.Type;

/** @hime5 dorvelin.behaviors.drop-edge */
const EDGE = 0.25;

/** @stability experimental */
export const dropPlace = (fraction: number): Place => {
  if (fraction < EDGE) {
    return DropPlace.enums.before;
  }
  if (fraction > FULL_SHARE - EDGE) {
    return DropPlace.enums.after;
  }
  return DropPlace.enums.inside;
};

const rowsIn = (node: HTMLElement): readonly Element[] =>
  Arr.fromIterable(node.querySelectorAll(`[${ROW}]`));

const idOf = (row: Element): string => row.getAttribute(ROW) ?? "";

const levelOf = (row: Element): number => Number(row.getAttribute("aria-level") ?? SINGLE_UNIT);

const rowAt = (node: HTMLElement, at: Readonly<{ x: number; y: number }>): Option.Option<Element> =>
  pipe(
    Option.fromNullOr(node.ownerDocument.elementFromPoint(at.x, at.y)),
    Option.flatMap((element) => Option.fromNullOr(element.closest(`[${ROW}]`))),
    Option.filter((row) => node.contains(row)),
  );

/** @hime5 dorvelin.behaviors.rows */
type Rows = readonly Element[];

/** @hime5 dorvelin.behaviors.keyed-place */
interface KeyedPlace {
  readonly row: Option.Option<Element>;
  readonly place: Place;
}

/** @hime5 dorvelin.behaviors.key-places */
const KEY_PLACES: Readonly<
  Record<string, (rows: Readonly<{ before: Rows; after: Rows; level: number }>) => KeyedPlace>
> = {
  ArrowUp: ({ before }) => ({ row: Arr.last(before), place: DropPlace.enums.before }),
  ArrowDown: ({ after, level }) => ({
    row: pipe(
      after,
      Arr.findFirst((row) => levelOf(row) <= level),
    ),
    place: DropPlace.enums.after,
  }),
  ArrowRight: ({ before, level }) => ({
    row: pipe(
      before,
      Arr.findLast((row) => levelOf(row) <= level),
      Option.filter((row) => levelOf(row) === level),
    ),
    place: DropPlace.enums.inside,
  }),
  ArrowLeft: ({ before, level }) => ({
    row: pipe(
      before,
      Arr.findLast((row) => levelOf(row) < level),
    ),
    place: DropPlace.enums.after,
  }),
};

const keyedPlace = (rows: Rows, at: number, key: string): Option.Option<KeyedPlace> => {
  const before = pipe(rows, Arr.take(at));
  const after = pipe(rows, Arr.drop(at + PLACE_STEP));
  const level = pipe(
    Arr.get(rows, at),
    Option.match({ onNone: () => SINGLE_UNIT, onSome: levelOf }),
  );
  return pipe(
    Option.fromUndefinedOr(KEY_PLACES[key]),
    Option.map((find) => find({ before, after, level })),
  );
};

const byKeys = (
  node: HTMLElement,
  signal: AbortSignal,
  tell: (told: AnyMove) => void,
): Effect.Effect<void> =>
  Effect.sync(() => {
    node.addEventListener(
      "keydown",
      (event) => {
        if (!event.altKey) {
          return;
        }
        const rows = rowsIn(node);
        const active = node.getAttribute("aria-activedescendant");
        const at = pipe(
          rows,
          Arr.findFirstIndex((row) => row.id === active || row === event.target),
          Option.getOrElse(() => -PLACE_STEP),
        );
        const aim = pipe(
          keyedPlace(rows, at, event.key),
          Option.flatMap(({ row, place }) =>
            pipe(
              row,
              Option.map((target) => ({ target, place })),
            ),
          ),
        );
        pipe(
          Option.all([Arr.get(rows, at), aim]),
          Option.map(([moving, { target, place }]) => {
            event.preventDefault();
            event.stopImmediatePropagation();
            tell({ phase: "end", id: idOf(moving), target: idOf(target), place });
            return target;
          }),
        );
      },
      { signal, capture: true },
    );
  });

/** @stability experimental */
export const TrackTreeDrag = behavior<AnyMove>()(
  "DorvelinTrackTreeDrag",
  { disabled: Schema.optional(Schema.Boolean) },
  ({ node, signal, latest, tell }) =>
    Effect.gen(function* attach() {
      yield* byKeys(node, signal, (told) => {
        if (latest().disabled !== true) {
          tell(told);
        }
      });
      yield* trackPull(node, {
        signal,
        accepts: () => latest().disabled !== true,
        pulled: ({ phase, origin, x, y }) => {
          const row = rowAt(node, { x, y });
          const place = pipe(
            row,
            Option.map((element) => {
              const rect = element.getBoundingClientRect();
              return dropPlace((y - rect.top) / rect.height);
            }),
            Option.getOrElse(() => "inside" as const),
          );
          pipe(
            Option.fromNullOr(origin.closest(`[${ROW}]`)),
            Option.map((moving) => {
              const id = idOf(moving);
              const target = pipe(
                row,
                Option.map(idOf),
                Option.filter((other) => other !== id),
                Option.getOrNull,
              );
              tell({ phase, id, target, place });
              return id;
            }),
          );
        },
      });
    }),
);

/** @stability experimental */
export interface TreeNode<Node> {
  readonly value: string;
  readonly children?: readonly Node[] | undefined;
}

const holds = <Node extends TreeNode<Node>>(node: Node, value: string): boolean =>
  node.value === value ||
  pipe(
    node.children ?? [],
    Arr.some((child) => holds(child, value)),
  );

const found = <Node extends TreeNode<Node>>(
  nodes: readonly Node[],
  value: string,
): Option.Option<Node> =>
  pipe(
    nodes,
    Arr.findFirst((node) => holds(node, value)),
    Option.flatMap((node) => {
      if (node.value === value) {
        return Option.some(node);
      }
      return found(node.children ?? [], value);
    }),
  );

const without = <Node extends TreeNode<Node>>(
  nodes: readonly Node[],
  value: string,
): readonly Node[] =>
  pipe(
    nodes,
    Arr.filter((node) => node.value !== value),
    Arr.map((node) => {
      if (Predicate.isUndefined(node.children) || !holds(node, value)) {
        return node;
      }
      return { ...node, children: without(node.children, value) };
    }),
  );

const placed = <Node extends TreeNode<Node>>(
  nodes: readonly Node[],
  moving: Node,
  { target, place }: Readonly<{ target: string; place: Place }>,
): readonly Node[] =>
  pipe(
    nodes,
    Arr.flatMap((node) => {
      if (node.value !== target && Predicate.isUndefined(node.children)) {
        return [node];
      }
      if (node.value !== target) {
        return [{ ...node, children: placed(node.children ?? [], moving, { target, place }) }];
      }
      if (place === DropPlace.enums.before) {
        return [moving, node];
      }
      if (place === DropPlace.enums.after) {
        return [node, moving];
      }
      return [{ ...node, children: [...(node.children ?? []), moving] }];
    }),
  );

/** @stability experimental */
export const movedInTree = <Node extends TreeNode<Node>>(
  nodes: readonly Node[],
  { id, target, place }: Omit<AnyMove, "phase">,
): readonly Node[] =>
  pipe(
    Option.all([found(nodes, id), Option.fromNullOr(target)]),
    Option.filter(([moving, onto]) => !holds(moving, onto) && Option.isSome(found(nodes, onto))),
    Option.match({
      onNone: () => nodes,
      onSome: ([moving, onto]) => placed(without(nodes, id), moving, { target: onto, place }),
    }),
  );
