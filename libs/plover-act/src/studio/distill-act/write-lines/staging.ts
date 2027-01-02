import { Array as Arr, Option, pipe } from "effect";

import { NO_ENTRIES, PLACE_STEP, indices } from "#/arithmetic/index.ts";
import type { Plan } from "#/studio/distill-act/plan-act/index.ts";
import { viewsOf } from "#/studio/distill-act/plan-act/index.ts";

import { flowsAround, isInFlow, wrappingFlows, isInline } from "./flow.ts";
import type { Line } from "./lines.ts";
import { across, rule, stamped } from "./lines.ts";
import { BLOCK, INLINE, closeSizing, placing, ratioOf, sizing } from "./placing.ts";
import type { Axis } from "./placing.ts";
import { letteringOf } from "./sizes.ts";
import { isShown } from "./steps.ts";
import { isBlankText, wordPlaceLines } from "./text-lines.ts";

/** @hime5 plover.plover-act.box-lines.boxed */
const BOXED = { words: false };

const sizeLinesOf = (plan: Plan, part: number): readonly Line[] => {
  const put = across(plan, part);
  if (plan.flows.has(part)) {
    return pipe(
      [...put(closeSizing(INLINE)), ...put(closeSizing(BLOCK))],
      Arr.filter(({ kind }) => kind !== "problem"),
    );
  }
  const width = put(sizing(plan, INLINE));
  return pipe(
    ratioOf(viewsOf(plan, plan, part)),
    Option.match({
      onNone: () => [...width, ...put(sizing(plan, BLOCK))],
      onSome: (ratio) => [...width, stamped(rule({ "aspect-ratio": String(ratio) }), part, "")],
    }),
  );
};

const layoutLines = (plan: Plan, part: number): readonly Line[] => {
  const put = across(plan, part);
  const place = (axis: Axis): readonly Line[] => put(placing(plan, axis, BOXED));
  if (!isInFlow(plan, part)) {
    return [...sizeLinesOf(plan, part), ...place(INLINE), ...place(BLOCK)];
  }
  if (isInline(plan, part) && plan.flows.has(part)) {
    return [];
  }
  return sizeLinesOf(plan, part);
};

/**
 * @hime5 plover.plover-act.staging.staging
 * @internal
 */
export interface Staging {
  readonly plan: Plan;
  readonly kept: readonly number[];
  readonly layout: readonly Line[];
  readonly lettering: readonly Line[];
}

const isText = ({ parts }: Plan, part: number): boolean =>
  Option.exists(Arr.get(parts, part), ({ kind }) => kind === "text");

const under = ({ parts }: Plan, part: number): readonly number[] =>
  pipe(
    parts,
    Arr.map(({ parent }, order) => ({ parent, order })),
    Arr.filter(({ parent }) => parent === part),
    Arr.map(({ order }) => order),
  );

const isKept =
  (plan: Plan) =>
  (part: number): boolean => {
    const subject = { plan, part };
    if (isText(plan, part) && isBlankText(subject) && !isInFlow(plan, part)) {
      return false;
    }
    return isShown(subject) || pipe(under(plan, part), Arr.some(isKept(plan)));
  };

const placed =
  (plan: Plan) =>
  (part: number): readonly Line[] => {
    if (!isText(plan, part)) {
      return layoutLines(plan, part);
    }
    if (isInFlow(plan, part)) {
      return [];
    }
    return wordPlaceLines({ plan, part });
  };

const failedIn = (lines: readonly Line[]): readonly number[] =>
  pipe(
    lines,
    Arr.filter(({ kind }) => kind === "problem"),
    Arr.map(({ part }) => part),
    Arr.dedupe,
  );

const settled = (plan: Plan): Pick<Staging, "plan" | "kept" | "layout"> => {
  const kept = pipe(indices(plan.parts.length), Arr.filter(isKept(plan)));
  const layout = pipe(kept, Arr.flatMap(placed(plan)));
  const failed = failedIn(layout);
  const flows = flowsAround(plan, failed);
  if (failed.length === NO_ENTRIES || flows.size === plan.flows.size) {
    return { plan, kept, layout };
  }
  return settled({ ...plan, flows });
};

const rooted =
  (roots: readonly number[]) =>
  (line: Line): readonly Line[] => {
    if (line.kind === "problem") {
      return [line];
    }
    return pipe(
      roots,
      Arr.map((part) => ({ ...line, part })),
    );
  };

/** @internal */
export const stagingOf = (first: Plan): Staging => {
  const { sizes, lines } = letteringOf(first);
  const plan = { ...first, sizes };
  const root = rooted(under(plan, -PLACE_STEP));
  return {
    ...settled({ ...plan, flows: wrappingFlows(plan) }),
    lettering: pipe(lines, Arr.flatMap(root)),
  };
};
