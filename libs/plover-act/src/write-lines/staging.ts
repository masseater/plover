import { Array as Arr, Option, pipe } from "effect";

import { NONE, ONE, indices } from "#/arithmetic/index.ts";
import type { Plan } from "#/plan-act/index.ts";

import { layoutLines } from "./box-lines.ts";
import { flowsAround, isInFlow, wrappingFlows } from "./flow.ts";
import type { Line } from "./lines.ts";
import { letteringOf } from "./sizes.ts";
import { isShown } from "./steps.ts";
import { isBlankText, wordPlaceLines } from "./text-lines.ts";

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
  if (failed.length === NONE || flows.size === plan.flows.size) {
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
  const root = rooted(under(plan, -ONE));
  return {
    ...settled({ ...plan, flows: wrappingFlows(plan) }),
    lettering: pipe(lines, Arr.flatMap(root)),
  };
};
