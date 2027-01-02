import { Array as Arr, Option, pipe } from "effect";

import { NO_ENTRIES, nice } from "#/arithmetic/index.ts";
import { viewsOf } from "#/studio/distill-act/plan-act/index.ts";
import type { Camp, Plan, View } from "#/studio/distill-act/plan-act/index.ts";

/**
 * @hime5 plover.plover-act.lines.stop
 * @internal
 */
export interface Stop {
  readonly place: number;
  readonly value: string;
}

/**
 * @hime5 plover.plover-act.lines.draft
 * @internal
 */
export type Draft =
  | Readonly<{ kind: "rule"; props: Readonly<Record<string, string>> }>
  | Readonly<{ kind: "track"; prop: string; stops: readonly Stop[]; stepped: boolean }>;

/**
 * @hime5 plover.plover-act.lines.line
 * @internal
 */
export type Line =
  | (Draft & Readonly<{ part: number; test: string }>)
  | Readonly<{ kind: "problem"; part: number; what: string }>;

/**
 * @hime5 plover.plover-act.lines.attempt
 * @internal
 */
export interface Attempt {
  readonly what: string;
  readonly make: (views: readonly View[]) => Option.Option<readonly Draft[]>;
  readonly read?: (view: View) => number;
}

/** @internal */
export const rule = (props: Readonly<Record<string, string>>): Draft => ({ kind: "rule", props });

/** @internal */
export const problem = (part: number, what: string): Line => ({ kind: "problem", part, what });

/** @internal */
export const stamped = (draft: Draft, part: number, test: string): Line => ({
  ...draft,
  part,
  test,
});

const inCamp =
  (plan: Plan, part: number, { make }: Attempt) =>
  (camp: Camp): Option.Option<readonly Line[]> => {
    const views = viewsOf(plan, camp, part);
    if (views.length === NO_ENTRIES) {
      return Option.some([]);
    }
    return pipe(make(views), Option.map(Arr.map((draft) => stamped(draft, part, camp.test))));
  };

const measuredIn = (plan: Plan, part: number, read: (view: View) => number): string => {
  const sizes = pipe(
    viewsOf(plan, plan, part),
    Arr.map((view) => `${view.width}x${view.height}: ${nice(read(view))}`),
    Arr.join(", "),
  );
  return ` (${sizes})`;
};

const measured = (plan: Plan, part: number, { read }: Attempt): string =>
  Option.match(Option.fromUndefinedOr(read), {
    onNone: () => "",
    onSome: (found) => measuredIn(plan, part, found),
  });

/** @internal */
export const split = (
  { partitions }: Plan,
  make: (camp: Camp) => Option.Option<readonly Line[]>,
): Option.Option<readonly Line[]> =>
  pipe(
    partitions,
    Arr.map((camps) => Option.all(pipe(camps, Arr.map(make)))),
    Option.firstSomeOf,
    Option.map(Arr.flatten),
  );

/** @internal */
export const across =
  (plan: Plan, part: number) =>
  (attempt: Attempt): readonly Line[] =>
    pipe(
      split(plan, inCamp(plan, part, attempt)),
      Option.getOrElse(() => [problem(part, `${attempt.what}${measured(plan, part, attempt)}`)]),
    );
