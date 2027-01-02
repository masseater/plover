import { Array as Arr, Option, Record as Rec, pipe } from "effect";

import { NO_ENTRIES, ONLY_ENTRY, largest } from "#/arithmetic/index.ts";

/**
 * @hime5 plover.plover-act.terms.bases
 * @internal
 */
export type Bases = Readonly<Record<string, readonly number[]>>;

/**
 * @hime5 plover.plover-act.terms.fitting
 * @internal
 */
export interface Fitting {
  readonly values: readonly number[];
  readonly bases: Bases;
  readonly tolerance: number;
  readonly most?: number;
  readonly limits?: boolean;
}

/**
 * @hime5 plover.plover-act.terms.term
 * @internal
 */
export interface Term {
  readonly size: number;
  readonly unit: string;
}

/** @hime5 plover.plover-act.terms.units */
const UNITS: Readonly<Record<string, string>> = {
  px: "px",
  wide: "cqw",
  high: "cqh",
  low: "cqmin",
  em: "em",
  own: "%",
};

/** @internal */
export const termText = ({ size, unit }: Term): string =>
  Option.match(Rec.get(UNITS, unit), {
    onNone: () => `var(${unit}) * ${size}`,
    onSome: (name) => `${size}${name}`,
  });

/** @internal */
export const sumText = (terms: readonly Term[]): string => {
  const left = pipe(
    terms,
    Arr.filter(({ size }) => size !== NO_ENTRIES),
  );
  const plain = pipe(
    left,
    Arr.every(({ unit }) => unit in UNITS),
  );
  if (left.length === NO_ENTRIES) {
    return "0px";
  }
  if (left.length === ONLY_ENTRY && plain) {
    return pipe(left, Arr.map(termText), Arr.join(""));
  }
  return `calc(${pipe(left, Arr.map(termText), Arr.join(" + "))})`;
};

/** @internal */
export const errorOf = (made: readonly number[], values: readonly number[]): number =>
  largest(Arr.zipWith(made, values, (one, other) => Math.abs(one - other)));

/**
 * @hime5 plover.plover-act.terms.solution
 * @internal
 */
export interface Solution {
  readonly text: string;
  readonly error: number;
}
