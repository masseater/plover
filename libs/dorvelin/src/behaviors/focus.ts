import { Array as Arr, MutableRef, Option, Order, Schema, pipe } from "effect";

import { held } from "#/motion/index.ts";
import { ONE, TWO, ZERO } from "#/numbers.ts";

import { behavior } from "./behavior.ts";
import { arrowOf } from "./drag.ts";
import type { Way } from "./drag.ts";

/** @hime5 dorvelin.behaviors.focus-item */
const ITEM = "[data-focus-item]";

/** @hime5 dorvelin.behaviors.focusable */
const FOCUSABLE =
  'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"]),[contenteditable=true]';

const elementsIn = (node: ParentNode, selector: string): readonly HTMLElement[] =>
  pipe(
    Arr.fromIterable(node.querySelectorAll(selector)),
    Arr.filter((item) => item instanceof HTMLElement),
  );

const roving = (items: readonly HTMLElement[], current: HTMLElement): void => {
  for (const item of items) {
    item.tabIndex = -Number(item !== current);
  }
};

const rovingIn = (node: HTMLElement, signal: AbortSignal): void => {
  const arrange = (): void => {
    const items = elementsIn(node, ITEM);
    const focused = pipe(
      items,
      Arr.findFirst((item) => item.contains(node.ownerDocument.activeElement)),
      Option.orElse(() =>
        pipe(
          items,
          Arr.findFirst((item) => item.tabIndex === ZERO),
        ),
      ),
      Option.orElse(() => Arr.head(items)),
    );
    pipe(
      focused,
      Option.map((current) => {
        roving(items, current);
        return current;
      }),
    );
  };
  arrange();
  const observer = new MutationObserver(arrange);
  observer.observe(node, { childList: true, subtree: true });
  node.addEventListener("focusin", arrange, { signal });
  signal.addEventListener("abort", () => {
    observer.disconnect();
  });
};

const focusedIn = (
  node: HTMLElement,
): Option.Option<{ readonly items: readonly HTMLElement[]; readonly at: number }> => {
  const items = elementsIn(node, ITEM);
  return pipe(
    items,
    Arr.findFirstIndex((item) => item === node.ownerDocument.activeElement),
    Option.map((at) => ({ items, at })),
  );
};

const focusAt = (items: readonly HTMLElement[], at: number): Option.Option<HTMLElement> =>
  pipe(
    Arr.get(items, at),
    Option.map((item) => {
      item.focus();
      return item;
    }),
  );

/** @hime5 dorvelin.behaviors.grid-place */
export interface GridPlace {
  readonly at: number;
  readonly count: number;
  readonly columns: number;
}

const rowEdge = (key: string, { at, count, columns }: GridPlace): Option.Option<number> => {
  const start = at - (at % columns);
  if (key === "Home") {
    return Option.some(start);
  }
  return Option.liftPredicate(Math.min(start + columns, count) - ONE, () => key === "End");
};

/** @stability experimental */
export const gridStep = ({ dx, dy }: Way, { at, count, columns }: GridPlace): number => {
  const column = at % columns;
  if (dx !== ZERO) {
    return (
      at - column + held(column + Math.sign(dx), ZERO, Math.min(columns, count - at + column) - ONE)
    );
  }
  const next = at + Math.sign(dy) * columns;
  if (next < ZERO || next >= count) {
    return at;
  }
  return next;
};

/** @stability experimental */
export const MoveGridFocus = behavior<never>()(
  "DorvelinMoveGridFocus",
  { columns: Schema.Finite },
  ({ node, signal, latest }) => {
    rovingIn(node, signal);
    node.addEventListener(
      "keydown",
      (event) => {
        pipe(
          focusedIn(node),
          Option.flatMap(({ items, at }) => {
            const place = { at, count: Arr.length(items), columns: latest().columns };
            return pipe(
              arrowOf(event, ONE),
              Option.map((way) => gridStep(way, place)),
              Option.orElse(() => rowEdge(event.key, place)),
              Option.flatMap((next) => focusAt(items, next)),
            );
          }),
          Option.map((item) => {
            event.preventDefault();
            return item;
          }),
        );
      },
      { signal },
    );
  },
);

/** @hime5 dorvelin.behaviors.place-rect */
export interface PlaceRect {
  readonly left: number;
  readonly top: number;
  readonly width: number;
  readonly height: number;
}

/** @hime5 dorvelin.behaviors.sideways-cost */
const SIDEWAYS = 2;

/** @hime5 dorvelin.behaviors.cheapest */
const CHEAPEST = pipe(
  Order.Number,
  Order.mapInput(({ cost }: { readonly cost: number }) => cost),
);

const middleOf = ({ left, top, width, height }: PlaceRect): Way => ({
  dx: left + width / TWO,
  dy: top + height / TWO,
});

const distance = (from: PlaceRect, to: PlaceRect, way: Way): Option.Option<number> => {
  const start = middleOf(from);
  const end = middleOf(to);
  const ahead = (end.dx - start.dx) * Math.sign(way.dx) + (end.dy - start.dy) * Math.sign(way.dy);
  const aside = Math.abs((end.dx - start.dx) * way.dy) + Math.abs((end.dy - start.dy) * way.dx);
  return Option.liftPredicate(ahead + aside * SIDEWAYS, () => ahead > ONE);
};

/** @stability experimental */
export const nearestIn = (
  way: Way,
  from: PlaceRect,
  places: readonly PlaceRect[],
): Option.Option<number> => {
  const unit = { dx: Math.sign(way.dx), dy: Math.sign(way.dy) };
  return pipe(
    places,
    Arr.map((place, index) =>
      pipe(
        distance(from, place, unit),
        Option.map((cost) => ({ cost, index })),
      ),
    ),
    Arr.getSomes,
    Arr.sortBy(CHEAPEST),
    Arr.head,
    Option.map(({ index }) => index),
  );
};

/** @stability experimental */
export const MoveSpatialFocus = behavior<never>()(
  "DorvelinMoveSpatialFocus",
  {},
  ({ node, signal }) => {
    rovingIn(node, signal);
    node.addEventListener(
      "keydown",
      (event) => {
        pipe(
          Option.all([arrowOf(event, ONE), focusedIn(node)]),
          Option.flatMap(([way, { items, at }]) => {
            const rects = pipe(
              items,
              Arr.map((item) => item.getBoundingClientRect()),
            );
            return pipe(
              Arr.get(rects, at),
              Option.flatMap((from) => nearestIn(way, from, rects)),
              Option.flatMap((next) => focusAt(items, next)),
            );
          }),
          Option.map((item) => {
            event.preventDefault();
            return item;
          }),
        );
      },
      { signal },
    );
  },
);

/** @stability experimental */
export const KeepFocus = behavior<"recovered">()(
  "DorvelinKeepFocus",
  {},
  ({ node, signal, tell }) => {
    const last = MutableRef.make(Option.none<{ readonly item: Element; readonly at: number }>());
    const remember = (): void => {
      const { activeElement } = node.ownerDocument;
      const at = pipe(
        elementsIn(node, FOCUSABLE),
        Arr.findFirstIndex((item) => item === activeElement),
      );
      pipe(
        Option.all({ item: Option.fromNullOr(activeElement), at }),
        Option.map((seen) => MutableRef.set(last, Option.some(seen))),
      );
    };
    const recover = (): void => {
      const lost = pipe(
        MutableRef.get(last),
        Option.filter(({ item }) => !item.isConnected),
        Option.filter(() => node.ownerDocument.activeElement === node.ownerDocument.body),
      );
      pipe(
        lost,
        Option.map(({ at }) => {
          const items = elementsIn(node, FOCUSABLE);
          const next = pipe(
            Arr.get(items, at),
            Option.orElse(() => Arr.last(items)),
            Option.getOrElse(() => node),
          );
          next.focus();
          tell("recovered");
          return next;
        }),
      );
    };
    const observer = new MutationObserver(recover);
    observer.observe(node, { childList: true, subtree: true });
    node.addEventListener("focusin", remember, { signal });
    signal.addEventListener("abort", () => {
      observer.disconnect();
    });
  },
);
