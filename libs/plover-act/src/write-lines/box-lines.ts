import { Array as Arr, Option, Record as Rec, String as Str, pipe } from "effect";

import { viewsOf } from "#/plan-act/index.ts";
import type { Plan } from "#/plan-act/index.ts";

import { isInFlow, isInline } from "./flow.ts";
import { lengthsText } from "./lengths.ts";
import { across, problem, rule, stamped } from "./lines.ts";
import type { Attempt, Line } from "./lines.ts";
import { BLOCK, INLINE, closeSizing, placing, ratioOf, sizing } from "./placing.ts";
import type { Axis } from "./placing.ts";
import { changeProblems, isEverywhere, looksIn } from "./subject.ts";
import type { Subject } from "./subject.ts";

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

/** @internal */
export const layoutLines = (plan: Plan, part: number): readonly Line[] => {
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

/** @hime5 plover.plover-act.box-lines.flowing */
const FLOWING: Readonly<Record<string, string>> = {
  "margin-top": "0px",
  "margin-right": "0px",
  "margin-bottom": "0px",
  "margin-left": "0px",
  "flex-grow": "0",
  "align-self": "auto",
  "justify-self": "auto",
  "vertical-align": "baseline",
};

/** @hime5 plover.plover-act.box-lines.holding */
const HOLDING: Readonly<Record<string, string>> = {
  "flex-direction": "row",
  "flex-wrap": "nowrap",
  "align-items": "normal",
  "align-content": "normal",
  "justify-content": "normal",
  "justify-items": "normal",
  "grid-template-columns": "none",
  "padding-top": "0px",
  "padding-right": "0px",
  "padding-bottom": "0px",
  "padding-left": "0px",
  "row-gap": "normal",
  "column-gap": "normal",
};

/** @hime5 plover.plover-act.box-lines.sides */
const SIDES: Readonly<Record<string, string>> = {
  top: "block-start",
  right: "inline-end",
  bottom: "block-end",
  left: "inline-start",
};

/** @hime5 plover.plover-act.box-lines.shipped */
const SHIPPED: Readonly<Record<string, string>> = pipe(
  Rec.toEntries(SIDES),
  Arr.flatMap(([side, shipped]) => [
    [`margin-${side}`, `margin-${shipped}`] as const,
    [`padding-${side}`, `padding-${shipped}`] as const,
  ]),
  Rec.fromEntries,
);

/** @hime5 plover.plover-act.box-lines.auto */
const AUTO = "auto";

const copied = (name: string): Attempt => ({
  what: `Its ${name} follows no rule of the screen size`,
  make: (views) =>
    pipe(
      lengthsText(views, looksIn(views, name)),
      Option.orElse(() => Option.liftPredicate(AUTO, () => Str.startsWith("margin")(name))),
      Option.map((text) => [rule({ [SHIPPED[name] ?? name]: text })]),
    ),
});

const copiedLines =
  (subject: Subject) =>
  ([name, rest]: readonly [string, string]): readonly Line[] => {
    if (isEverywhere(subject, name, rest)) {
      return [];
    }
    return across(subject.plan, subject.part)(copied(name));
  };

/** @internal */
export const flowLines = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  const copy = copiedLines(subject);
  const lines: Line[] = [];
  if (isInFlow(plan, part)) {
    lines.push(
      stamped(rule({ position: "relative" }), part, ""),
      ...pipe(Rec.toEntries(FLOWING), Arr.flatMap(copy)),
    );
  }
  if (plan.flows.has(part)) {
    lines.push(...pipe(Rec.toEntries(HOLDING), Arr.flatMap(copy)));
  }
  if (isInFlow(plan, part) || plan.flows.has(part)) {
    return [...copy(["display", "inline"]), ...lines];
  }
  return lines;
};

/** @internal */
export const stillnessProblems = (subject: Subject): readonly Line[] => {
  const { plan, part } = subject;
  const views = viewsOf(plan, plan, part);
  const found: Line[] = [];
  if (
    pipe(
      views,
      Arr.some(({ shot }) => shot.drifts),
    )
  ) {
    found.push(
      problem(
        part,
        "Its place or size in the layout changes during the act, which lays out the page on every frame. Move it with translate and scale",
      ),
    );
  }
  if (
    pipe(
      views,
      Arr.some(({ shot }) => shot.skewed),
    )
  ) {
    found.push(
      problem(
        part,
        "It is skewed or turned in depth. An act moves in the plane: translate, rotate and scale",
      ),
    );
  }
  return [...found, ...changeProblems(subject, ["font-size", "letter-spacing"])];
};
