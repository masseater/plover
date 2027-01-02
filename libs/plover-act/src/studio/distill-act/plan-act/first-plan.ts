import { Array as Arr, Option, pipe } from "effect";

import { PLACE_STEP, largest } from "#/arithmetic/index.ts";
import { paletteOf } from "#/studio/distill-act/paints/index.ts";
import type { Take } from "#/take/index.ts";

import { dressed } from "./dress.ts";
import { expanded } from "./expand.ts";
import { partitionsOf } from "./plan.ts";
import type { Plan } from "./plan.ts";

/** @hime5 plover.plover-act.first-plan.no-flows */
const NO_FLOWS: Plan["flows"] = new Set();

const lastOf = ({ shots }: Take): number =>
  largest(
    pipe(
      shots,
      Arr.map(({ motion }) => motion.inline.length - PLACE_STEP),
    ),
  );

const planOver = (last: number, takes: readonly Take[]): Option.Option<Plan> =>
  pipe(
    Arr.head(takes),
    Option.map(({ parts, palette, fonts }) => ({
      parts,
      last,
      takes,
      partitions: partitionsOf(takes),
      palette: paletteOf(palette),
      fonts,
      sizes: [],
      flows: NO_FLOWS,
    })),
  );

/** @internal */
export const firstPlan = (raw: readonly Take[], still: number): Option.Option<Plan> => {
  const last = largest(pipe(raw, Arr.map(lastOf)));
  const place = Math.round(still * last);
  return planOver(
    last,
    pipe(
      raw,
      Arr.map((take) => dressed(expanded(take, place))),
    ),
  );
};
