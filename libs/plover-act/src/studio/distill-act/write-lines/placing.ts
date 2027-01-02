import { Array as Arr, Option, pipe } from "effect";

import {
  FULL_SHARE,
  HALVES,
  MIDWAY,
  ORIGIN,
  PAIR_SIZE,
  START_INDEX,
  at,
  nice,
} from "#/arithmetic/index.ts";
import { fit } from "#/studio/distill-act/fit-terms/index.ts";
import type { Bases } from "#/studio/distill-act/fit-terms/index.ts";
import { column, screenBases, sizeBases, sizeOfText } from "#/studio/distill-act/plan-act/index.ts";
import type { Plan, View } from "#/studio/distill-act/plan-act/index.ts";

import { rule } from "./lines.ts";
import type { Attempt, Draft } from "./lines.ts";

/**
 * @hime5 plover.plover-act.placing.axis
 * @internal
 */
export interface Axis {
  readonly near: string;
  readonly far: string;
  readonly margin: string;
  readonly size: string;
  readonly from: (view: View) => number;
  readonly own: (view: View) => number;
  readonly room: (view: View) => number;
}

/**
 * @hime5 plover.plover-act.placing.inline
 * @internal
 */
export const INLINE: Axis = {
  near: "inset-inline-start",
  far: "inset-inline-end",
  margin: "margin-inline",
  size: "inline-size",
  from: ({ box }) => box.inline,
  own: ({ box }) => box.width,
  room: ({ room }) => room.width,
};

/**
 * @hime5 plover.plover-act.placing.block
 * @internal
 */
export const BLOCK: Axis = {
  near: "inset-block-start",
  far: "inset-block-end",
  margin: "margin-block",
  size: "block-size",
  from: ({ box }) => box.block,
  own: ({ box }) => box.height,
  room: ({ room }) => room.height,
};

/** @hime5 plover.plover-act.placing.tight */
const TIGHT = 0.6;

/** @hime5 plover.plover-act.placing.loose */
const LOOSE = { tolerance: 0.9, most: 5 };

/** @hime5 plover.plover-act.placing.most-screen */
const MOST_SCREEN = 3;

/** @hime5 plover.plover-act.placing.lettered */
const LETTERED = 1.2;

/**
 * @hime5 plover.plover-act.placing.words
 * @internal
 */
export interface Words {
  readonly words: boolean;
}

const emBases = (views: readonly View[], { words }: Words): Bases => {
  if (words) {
    return { em: column(views, sizeOfText) };
  }
  return {};
};

const toleranceOf = ({ words }: Words): number => {
  if (words) {
    return LETTERED;
  }
  return TIGHT;
};

/** @internal */
export const closeFit =
  (views: readonly View[], kind: Words) =>
  (read: (view: View) => number): Option.Option<string> =>
    fit({
      values: column(views, read),
      bases: { ...screenBases(views), ...emBases(views, kind) },
      tolerance: toleranceOf(kind),
      most: PAIR_SIZE,
    });

const wideFit =
  (plan: Plan, views: readonly View[], kind: Words) =>
  (read: (view: View) => number): Option.Option<string> => {
    const values = column(views, read);
    const bases = { ...screenBases(views), ...emBases(views, kind) };
    return pipe(
      fit({ values, bases, tolerance: toleranceOf(kind), most: MOST_SCREEN }),
      Option.orElse(() =>
        fit({
          values,
          bases: { ...screenBases(views), ...sizeBases(plan, views) },
          tolerance: Math.max(LOOSE.tolerance, toleranceOf(kind)),
          most: LOOSE.most,
          limits: false,
        }),
      ),
    );
  };

const farOf =
  ({ room, from, own }: Axis) =>
  (view: View): number =>
    room(view) - from(view) - own(view);

const isCentered = (views: readonly View[], { room, from, own }: Axis): boolean =>
  pipe(
    views,
    Arr.every((view) => Math.abs(from(view) + (own(view) - room(view)) * MIDWAY) < TIGHT),
  );

const centered = ({ near, far, margin, size }: Axis, { words }: Words): readonly Draft[] => {
  if (words && size === INLINE.size) {
    return [rule({ [near]: "50%", translate: "-50% 0px" })];
  }
  if (words) {
    return [rule({ [near]: "0px", [far]: "0px", [margin]: "auto", [size]: "fit-content" })];
  }
  return [rule({ [near]: "0px", [far]: "0px", [margin]: "auto" })];
};

const eitherSide = (
  axis: Axis,
  found: (read: (view: View) => number) => Option.Option<string>,
): Option.Option<readonly Draft[]> =>
  pipe(
    found(axis.from),
    Option.map((text) => [rule({ [axis.near]: text })]),
    Option.orElse(() =>
      pipe(
        found(farOf(axis)),
        Option.map((text) => [rule({ [axis.far]: text })]),
      ),
    ),
  );

/** @internal */
export const placing = (plan: Plan, axis: Axis, kind: Words): Attempt => ({
  what: `Its ${axis.near} follows no rule of the screen size`,
  read: axis.from,
  make: (views) =>
    pipe(
      Option.liftPredicate(centered(axis, kind), () => kind.words && isCentered(views, axis)),
      Option.orElse(() => eitherSide(axis, closeFit(views, kind))),
      Option.orElse(() =>
        Option.liftPredicate(centered(axis, kind), () => isCentered(views, axis)),
      ),
      Option.orElse(() => eitherSide(axis, wideFit(plan, views, kind))),
    ),
});

/** @internal */
export const sizing = (plan: Plan, axis: Axis): Attempt => ({
  what: `Its ${axis.size} follows no rule of the screen size`,
  read: axis.own,
  make: (views) =>
    pipe(
      wideFit(plan, views, { words: false })(axis.own),
      Option.map((text) => [rule({ [axis.size]: text })]),
    ),
});

/** @internal */
export const closeSizing = (axis: Axis): Attempt => ({
  what: "",
  make: (views) =>
    pipe(
      closeFit(views, { words: false })(axis.own),
      Option.map((text) => [rule({ [axis.size]: text })]),
    ),
});

/** @hime5 plover.plover-act.placing.same-ratio */
const SAME_RATIO = 0.004;

/** @internal */
export const ratioOf = (views: readonly View[]): Option.Option<number> => {
  const ratios = column(views, ({ box }) => box.width / Math.max(box.height, FULL_SHARE / HALVES));
  const first = at(ratios, START_INDEX);
  return pipe(
    Option.liftPredicate(nice(first), (ratio) => ratio > ORIGIN),
    Option.filter(() =>
      pipe(
        ratios,
        Arr.every((ratio) => Math.abs(ratio - first) < SAME_RATIO),
      ),
    ),
  );
};
