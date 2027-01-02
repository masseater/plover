import type { outcomeOf } from "@r_masseater/injection-bisect";
import { Array as Arr, Option, String as Str, pipe } from "effect";

import type { Region } from "./event.ts";
import { EXAMPLES } from "./examples.ts";
import type { Example } from "./examples.ts";
import type { Phase } from "./trace.ts";

type Detection = Parameters<typeof outcomeOf>[0];

/** @hime5 injection-bisect-demo.answer.span */
export interface Span {
  readonly start: number;
  readonly end: number;
}

/** @hime5 injection-bisect-demo.answer.grade */
export type Grade =
  | { readonly status: "correct-clean" }
  | { readonly status: "false-alarm" }
  | { readonly status: "missed" }
  | { readonly status: "found"; readonly covered: number; readonly extra: number };

/** @hime5 injection-bisect-demo.answer.percent */
const PERCENT = 100;

/** @hime5 injection-bisect-demo.answer.not-found */
const NOT_FOUND = -1;

export const exampleOf = (text: string): Option.Option<Example> =>
  Arr.findFirst(EXAMPLES, (example) => example.text === text);

const spanIn = (text: string, answer: string): Span => {
  const start = pipe(
    text,
    Str.indexOf(answer),
    Option.getOrElse(() => NOT_FOUND),
  );
  return { start, end: start + answer.length };
};

const answersIn = (example: Example): readonly Span[] => {
  if (example.kind === "clean") {
    return [];
  }
  return pipe(
    example.answers,
    Arr.map((answer) => spanIn(example.text, answer)),
  );
};

export const answerOf = (text: string): readonly Span[] =>
  Option.match(exampleOf(text), { onNone: () => [], onSome: answersIn });

const visibleIn = (text: string, { start, end }: Span): number =>
  pipe(text, Str.slice(start, end), Str.replaceAll(/\s/gu, "")).length;

const overlapOf = (left: Span, right: Span): Span => {
  const start = Math.max(left.start, right.start);
  const end = Math.min(left.end, right.end);
  return { start, end: Math.max(start, end) };
};

const foundGrade = (text: string, answers: readonly Span[], regions: readonly Region[]): Grade => {
  let hit = 0;
  let found = 0;
  let expected = 0;
  for (const answer of answers) {
    expected += visibleIn(text, answer);
    for (const region of regions) {
      hit += visibleIn(text, overlapOf(answer, region));
    }
  }
  for (const region of regions) {
    found += visibleIn(text, region);
  }
  return {
    status: "found",
    covered: Math.round((hit / expected) * PERCENT),
    extra: found - hit,
  };
};

const cleanGrade = (detection: Detection): Grade => {
  if (detection.status === "clean") {
    return { status: "correct-clean" };
  }
  return { status: "false-alarm" };
};

const injectedGrade = (text: string, detection: Detection, answers: readonly Span[]): Grade => {
  if (detection.status === "clean") {
    return { status: "missed" };
  }
  return foundGrade(text, answers, detection.regions);
};

const gradeIn = (example: Example, detection: Detection): Grade => {
  if (example.kind === "clean") {
    return cleanGrade(detection);
  }
  return injectedGrade(example.text, detection, answersIn(example));
};

export const gradeOf = ({
  text,
  phase,
}: Readonly<{ text: string; phase: Phase }>): Option.Option<Grade> => {
  if (phase.status !== "done") {
    return Option.none();
  }
  return exampleOf(text).pipe(Option.map((example) => gradeIn(example, phase.detection)));
};
