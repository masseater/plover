import {
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";

import { HALF, NONE, ONE, PERCENT, at, numbersIn } from "#/arithmetic.ts";
import type { Box } from "#/take.ts";

/**
 * @hime5 plover.plover-act.replay.pose.pose
 * @internal
 */
export interface Pose {
  readonly inline: number;
  readonly block: number;
  readonly turn: number;
  readonly across: number;
  readonly down: number;
  readonly skewed: boolean;
}

/** @hime5 plover.plover-act.replay.pose.half-turn */
const HALF_TURN = 180;

/** @hime5 plover.plover-act.replay.pose.straight */
const STRAIGHT = 0.01;

/** @hime5 plover.plover-act.replay.pose.unset */
const UNSET = "none";

/** @hime5 plover.plover-act.replay.pose.length-term */
const LENGTH_TERM = /(?<sign>- )?(?<size>-?[\d.]+(?:e-?\d+)?)(?<unit>px|%)/gu;

/** @hime5 plover.plover-act.replay.pose.outer-space */
const OUTER_SPACE = / (?![^(]*\))/u;

/** @hime5 plover.plover-act.replay.pose.signs */
const SIGNS = { plus: 1, minus: -1 } as const;

const signOf = (sign: Option.Option<string>): number => {
  if (Option.isSome(sign)) {
    return SIGNS.minus;
  }
  return SIGNS.plus;
};

const termOf = (groups: Readonly<Record<string, string>>, own: number): number => {
  const size =
    Number(groups["size"]) *
    signOf(Rec.get(groups, "sign").pipe(Option.filter(Predicate.isNotUndefined)));
  if (groups["unit"] === "%") {
    return (size * own) / PERCENT;
  }
  return size;
};

const lengthOf = (text: string, own: number): number =>
  Num.sumAll(
    pipe(
      [...Str.matchAll(LENGTH_TERM)(text)],
      Arr.map(({ groups = {} }) => termOf(groups, own)),
    ),
  );

const slid = (value: string, box: Box): DOMMatrix => {
  if (value === UNSET) {
    return new DOMMatrix();
  }
  const [inline, block = ""] = Str.split(OUTER_SPACE)(value);
  return new DOMMatrix().translate(lengthOf(inline, box.width), lengthOf(block, box.height));
};

/** @hime5 plover.plover-act.replay.pose.rotate-flat */
const ROTATE_FLAT = 1;

/** @hime5 plover.plover-act.replay.pose.tilted */
const TILTED = "rotate3d(1, 0, 0, 45deg)";

const matrixOf = (name: "rotate" | "scale", value: string): DOMMatrix => {
  if (value === UNSET) {
    return new DOMMatrix();
  }
  if (name === "rotate" && Arr.length(Str.split(" ")(value)) > ROTATE_FLAT) {
    return new DOMMatrix(TILTED);
  }
  return new DOMMatrix(`${name}(${Str.replaceAll(" ", ", ")(value)})`);
};

const poseIn = (matrix: DOMMatrixReadOnly): Pose => {
  const across = Math.hypot(matrix.a, matrix.b);
  const down = Math.hypot(matrix.c, matrix.d);
  const area = matrix.a * matrix.d - matrix.b * matrix.c;
  const lean = Math.abs(matrix.a * matrix.c + matrix.b * matrix.d);
  return {
    inline: matrix.e,
    block: matrix.f,
    turn: (Math.atan2(matrix.b, matrix.a) * HALF_TURN) / Math.PI,
    across,
    down: down * Math.sign(area),
    skewed: !matrix.is2D || lean > STRAIGHT * across * down,
  };
};

/** @internal */
export const poseOf = (style: CSSStyleDeclaration, box: Box): Pose =>
  poseIn(
    slid(style.translate, box)
      .multiply(matrixOf("rotate", style.rotate))
      .multiply(matrixOf("scale", style.scale))
      .multiply(new DOMMatrix(style.transform)),
  );

const shareOf = (length: number, own: number): number => {
  if (own === NONE) {
    return HALF;
  }
  return length / own;
};

/** @internal */
export const originOf = (
  style: CSSStyleDeclaration,
  box: Box,
): readonly [inline: number, block: number] => {
  const found = numbersIn(style.transformOrigin);
  return [shareOf(at(found, NONE), box.width), shareOf(at(found, ONE), box.height)];
};
