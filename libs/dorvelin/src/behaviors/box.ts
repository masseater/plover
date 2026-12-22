import { Boolean as Bool, Option, Schema, String as Str, pipe } from "effect";

import { held } from "#/motion/index.ts";
import { ONE } from "#/numbers.ts";

import type { Way } from "./drag.ts";

/**
 * @hime5 dorvelin.behaviors.box
 * @stability experimental
 */
export const Box = Schema.Struct({
  x: Schema.Finite,
  y: Schema.Finite,
  width: Schema.Finite,
  height: Schema.Finite,
});

/** @stability experimental */
export const boxSchema = (): typeof Box => Box;

/** @stability experimental */
export type AnyBox = typeof Box.Type;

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

/**
 * @hime5 dorvelin.behaviors.edge
 * @stability experimental
 */
export const Edge = Schema.Enum({
  top: "top",
  right: "right",
  bottom: "bottom",
  left: "left",
  "top-left": "top-left",
  "top-right": "top-right",
  "bottom-left": "bottom-left",
  "bottom-right": "bottom-right",
} as const);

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

const inRatio = (box: AnyBox, edge: AnyEdge, ratio: number): AnyBox => {
  const byHeight = edge === Edge.enums.top || edge === Edge.enums.bottom;
  const width = Bool.match(byHeight, {
    onTrue: () => box.height * ratio,
    onFalse: () => box.width,
  });
  const height = width / ratio;
  return {
    x: pinned(Str.includes("left")(edge), box.x, box.width - width),
    y: pinned(Str.includes("top")(edge), box.y, box.height - height),
    width,
    height,
  };
};

/** @hime5 dorvelin.behaviors.unlimited */
const UNLIMITED = Number.POSITIVE_INFINITY;

const freelyResized = (
  box: AnyBox,
  { edge, dx, dy }: Way & { readonly edge: AnyEdge },
  { minWidth = ONE, minHeight = ONE, ...limits }: ResizeLimits,
): AnyBox => {
  const area = Option.fromUndefinedOr(limits.within);
  const wide = stretched(across(box), {
    by: dx,
    before: Str.includes("left")(edge),
    after: Str.includes("right")(edge),
    min: minWidth,
    most: limits.maxWidth ?? UNLIMITED,
    area: pipe(area, Option.map(across)),
  });
  const high = stretched(along(box), {
    by: dy,
    before: Str.includes("top")(edge),
    after: Str.includes("bottom")(edge),
    min: minHeight,
    most: limits.maxHeight ?? UNLIMITED,
    area: pipe(area, Option.map(along)),
  });
  return { x: wide.start, y: high.start, width: wide.size, height: high.size };
};

/** @stability experimental */
export const resizedBox = (
  box: AnyBox,
  pull: Way & { readonly edge: AnyEdge },
  limits: ResizeLimits = {},
): AnyBox => {
  const free = freelyResized(box, pull, limits);
  return pipe(
    Option.fromUndefinedOr(limits.ratio),
    Option.match({ onNone: () => free, onSome: (ratio) => inRatio(free, pull.edge, ratio) }),
  );
};
