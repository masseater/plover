import { Array as Arr, Option, pipe } from "effect";

import { FULL_SHARE, NO_ENTRIES, PLACE_STEP, indices } from "#/arithmetic/index.ts";
import { lookIn, viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { Plan } from "#/studio/distill-act/plan-act/index.ts";

/** @hime5 plover.plover-act.flow.lifted */
const LIFTED: ReadonlySet<string> = new Set(["absolute", "fixed"]);

const parentIn = ({ parts }: Plan, part: number): number =>
  pipe(
    Arr.get(parts, part),
    Option.match({ onNone: () => -PLACE_STEP, onSome: ({ parent }) => parent }),
  );

/** @internal */
export const isInFlow = (plan: Plan, part: number): boolean =>
  plan.flows.has(parentIn(plan, part)) &&
  pipe(
    viewsOf(plan, plan, part),
    Arr.every((view) => !LIFTED.has(lookIn(view, "position"))),
  );

/** @internal */
export const isInline = (plan: Plan, part: number): boolean =>
  pipe(
    viewsOf(plan, plan, part),
    Arr.some((view) => lookIn(view, "display") === "inline"),
  );

const isBox = ({ parts }: Plan, part: number): boolean =>
  Option.exists(Arr.get(parts, part), ({ kind }) => kind === "box");

const wraps = (plan: Plan, part: number): boolean =>
  Option.exists(Arr.get(plan.parts, part), ({ kind }) => kind === "text") &&
  pipe(
    viewsOf(plan, plan, part),
    Arr.some(({ box }) => box.lines > FULL_SHARE),
  );

const withInline = (plan: Plan, flows: ReadonlySet<number>): ReadonlySet<number> => {
  const own = { ...plan, flows };
  const more = pipe(
    indices(plan.parts.length),
    Arr.flatMap((part) => {
      if (!isBox(plan, part) || !isInline(plan, part)) {
        return [];
      }
      if (flows.has(part)) {
        return [parentIn(plan, part)];
      }
      return pipe(
        [part],
        Arr.filter(() => isInFlow(own, part)),
      );
    }),
    Arr.filter((part) => isBox(plan, part) && !flows.has(part)),
  );
  if (more.length === NO_ENTRIES) {
    return flows;
  }
  return withInline(plan, new Set([...flows, ...more]));
};

/** @internal */
export const wrappingFlows = (plan: Plan): ReadonlySet<number> => {
  const wrapping = pipe(
    indices(plan.parts.length),
    Arr.filter((part) => wraps(plan, part)),
    Arr.map((part) => parentIn(plan, part)),
  );
  return withInline(plan, new Set(wrapping));
};

/** @internal */
export const flowsAround = (plan: Plan, failed: readonly number[]): ReadonlySet<number> => {
  const around = pipe(
    failed,
    Arr.map((part) => parentIn(plan, part)),
    Arr.filter((part) => isBox(plan, part)),
  );
  return withInline(plan, new Set([...plan.flows, ...around]));
};
