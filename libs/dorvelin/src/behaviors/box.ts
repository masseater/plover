import { Boolean as Bool, Option, Schema, Struct, pipe } from "effect";

import type { AnyBox } from "#/box.ts";
import { held } from "#/motion/index.ts";
import { ORIGIN, SINGLE_UNIT } from "#/numbers.ts";

import type { Way } from "./drag.ts";

/**
 * @hime5 dorvelin.behaviors.move-limits
 * @stability experimental
 */
export interface MoveLimits {
  readonly within?: AnyBox | undefined;
  readonly grid?: number | undefined;
}

const onGrid = (value: number, grid: number | undefined): number =>
  pipe(
    Option.fromUndefinedOr(grid),
    Option.match({ onNone: () => value, onSome: (size) => Math.round(value / size) * size }),
  );

/** @stability experimental */
export const movedBox = (
  box: AnyBox,
  { dx, dy }: Way,
  { within, grid }: MoveLimits = {},
): AnyBox => {
  const at = { ...box, x: onGrid(box.x + dx, grid), y: onGrid(box.y + dy, grid) };
  return pipe(
    Option.fromUndefinedOr(within),
    Option.match({
      onNone: () => at,
      onSome: (area) => ({
        ...at,
        x: held(at.x, area.x, area.x + area.width - box.width),
        y: held(at.y, area.y, area.y + area.height - box.height),
      }),
    }),
  );
};

/** @hime5 dorvelin.behaviors.edges */
const EDGES = {
  top: { across: 0, along: -1 },
  right: { across: 1, along: 0 },
  bottom: { across: 0, along: 1 },
  left: { across: -1, along: 0 },
  "top-left": { across: -1, along: -1 },
  "top-right": { across: 1, along: -1 },
  "bottom-left": { across: -1, along: 1 },
  "bottom-right": { across: 1, along: 1 },
};

/**
 * @hime5 dorvelin.behaviors.edge
 * @stability experimental
 */
export const Edge = Schema.Literals(Struct.keys(EDGES));

/** @stability experimental */
export const edgeSchema = (): typeof Edge => Edge;

/** @stability experimental */
export type AnyEdge = typeof Edge.Type;

/**
 * @hime5 dorvelin.behaviors.resize-limits
 * @stability experimental
 */
export interface ResizeLimits {
  readonly minWidth?: number | undefined;
  readonly minHeight?: number | undefined;
  readonly maxWidth?: number | undefined;
  readonly maxHeight?: number | undefined;
  readonly ratio?: number | undefined;
  readonly within?: AnyBox | undefined;
}

/** @hime5 dorvelin.behaviors.axis-span */
interface AxisSpan {
  readonly start: number;
  readonly size: number;
}

/** @hime5 dorvelin.behaviors.axis-pull */
interface AxisPull {
  readonly by: number;
  readonly before: boolean;
  readonly after: boolean;
  readonly min: number;
  readonly most: number;
  readonly area: Option.Option<AxisSpan>;
}

const roomIn = ({ start, size }: AxisSpan, { before, most, area }: AxisPull): number =>
  pipe(
    area,
    Option.map((outer) =>
      Bool.match(before, {
        onTrue: () => start + size - outer.start,
        onFalse: () => outer.start + outer.size - start,
      }),
    ),
    Option.match({ onNone: () => most, onSome: (free) => Math.min(free, most) }),
  );

const stretched = (span: AxisSpan, pull: AxisPull): AxisSpan => {
  const { start, size } = span;
  const { by, before, after, min } = pull;
  const room = roomIn(span, pull);
  if (before) {
    const next = held(size - by, min, room);
    return { start: start + size - next, size: next };
  }
  if (after) {
    return { start, size: held(size + by, min, room) };
  }
  return { start, size };
};

const across = ({ x: start, width: size }: AnyBox): AxisSpan => ({ start, size });

const along = ({ y: start, height: size }: AnyBox): AxisSpan => ({ start, size });

const pinned = (before: boolean, start: number, shrunk: number): number =>
  start + Number(before) * shrunk;

/** @hime5 dorvelin.behaviors.unlimited */
const UNLIMITED = Number.POSITIVE_INFINITY;

/** @hime5 dorvelin.behaviors.edge-pull */
type EdgePull = Way & { readonly edge: AnyEdge };

/** @hime5 dorvelin.behaviors.pulls */
interface Pulls {
  readonly wide: AxisPull;
  readonly high: AxisPull;
}

const pullsOf = (
  { edge, dx, dy }: EdgePull,
  { minWidth = SINGLE_UNIT, minHeight = SINGLE_UNIT, ...limits }: ResizeLimits,
): Pulls => {
  const area = Option.fromUndefinedOr(limits.within);
  const side = EDGES[edge];
  return {
    wide: {
      by: dx,
      before: side.across < ORIGIN,
      after: side.across > ORIGIN,
      min: minWidth,
      most: limits.maxWidth ?? UNLIMITED,
      area: pipe(area, Option.map(across)),
    },
    high: {
      by: dy,
      before: side.along < ORIGIN,
      after: side.along > ORIGIN,
      min: minHeight,
      most: limits.maxHeight ?? UNLIMITED,
      area: pipe(area, Option.map(along)),
    },
  };
};

const freelyResized = (box: AnyBox, { wide, high }: Pulls): AnyBox => {
  const row = stretched(across(box), wide);
  const column = stretched(along(box), high);
  return { x: row.start, y: column.start, width: row.size, height: column.size };
};

const pulledSize = (size: number, { by, before }: AxisPull): number =>
  Bool.match(before, { onTrue: () => size - by, onFalse: () => size + by });

const resizedInRatio = (box: AnyBox, { wide, high }: Pulls, ratio: number): AnyBox => {
  const asked = Bool.match(wide.before || wide.after, {
    onTrue: () => pulledSize(box.width, wide),
    onFalse: () => pulledSize(box.height, high) * ratio,
  });
  const least = Math.max(wide.min, high.min * ratio);
  const most = Math.min(roomIn(across(box), wide), roomIn(along(box), high) * ratio);
  const width = Math.min(held(asked, least, most), most);
  const height = width / ratio;
  return {
    x: pinned(wide.before, box.x, box.width - width),
    y: pinned(high.before, box.y, box.height - height),
    width,
    height,
  };
};

/** @stability experimental */
export const resizedBox = (box: AnyBox, pull: EdgePull, limits: ResizeLimits = {}): AnyBox => {
  const pulls = pullsOf(pull, limits);
  return pipe(
    Option.fromUndefinedOr(limits.ratio),
    Option.match({
      onNone: () => freelyResized(box, pulls),
      onSome: (ratio) => resizedInRatio(box, pulls, ratio),
    }),
  );
};
