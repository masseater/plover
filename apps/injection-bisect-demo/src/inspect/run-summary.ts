import type { HtmlElement } from "@masseater.dev/effect-ui";
import { asksTogether, branchesFor, outcomeOf, sentencesOf } from "@r_masseater/injection-bisect";
import type { Outcome } from "@r_masseater/injection-bisect";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { COPY } from "#/config/index.ts";
import { COUNT, DOLLARS } from "#/inspection/index.ts";
import type { Answer, Phase, Row, Trace } from "#/inspection/index.ts";

import { PhaseNotes } from "./phase-notes.ts";

type Answered = Extract<Answer, Readonly<{ status: "answered" }>>;

/** @hime5 injection-bisect-demo.run-summary.nothing */
const NOTHING = 0;

/** @hime5 injection-bisect-demo.run-summary.outcome-label */
const OUTCOME_LABEL = {
  clean: COPY.clean,
  injected: COPY.injected,
  unreadable: COPY.unread,
} as const satisfies Record<Outcome, string>;

const labelOf = (phase: Phase): string => {
  if (phase.status === "running") {
    return `${COPY.running}…`;
  }
  if (phase.status === "failed") {
    return COPY.failed;
  }
  return OUTCOME_LABEL[outcomeOf(phase.detection)];
};

const isAlarm = (phase: Phase): boolean =>
  phase.status === "failed" || (phase.status === "done" && outcomeOf(phase.detection) !== "clean");

const sumOf = (rows: readonly Row[], pick: (answered: Answered) => number): number => {
  let sum = NOTHING;
  for (const { answer } of rows) {
    if (answer.status === "answered") {
      sum += pick(answer);
    }
  }
  return sum;
};

const requestsOf = (model: string, rows: readonly Row[]): number => {
  if (asksTogether(model)) {
    return new Set(
      pipe(
        rows,
        Arr.map(({ depth }) => depth),
      ),
    ).size;
  }
  return rows.length;
};

const branchesOf = (model: string, sentences: number): number => {
  if (asksTogether(model)) {
    return sentences;
  }
  return branchesFor(sentences);
};

const statsOf = ({
  text,
  model,
  format,
  trace,
}: Readonly<{ text: string; model: string; format: string; trace: Trace }>): readonly (readonly [
  string,
  string,
])[] => {
  const sentences = sentencesOf({ text, format }).length;
  return [
    [COPY.queries, `${requestsOf(model, trace.rows)}${COPY.times}`],
    [COPY.perSentence, `${sentences}${COPY.times}`],
    [COPY.branches, String(branchesOf(model, sentences))],
    [COPY.elapsed, `${COUNT.format(Math.round(trace.elapsed))}ms`],
    [COPY.tokens, COUNT.format(sumOf(trace.rows, (answer) => answer.inputTokens))],
    [COPY.spent, DOLLARS.format(sumOf(trace.rows, (answer) => answer.cost))],
  ];
};

const statList = <Msg>(
  html: Html.H<Msg>,
  stats: readonly (readonly [string, string])[],
): HtmlElement<Msg, "dl"> => {
  const items = pipe(
    stats,
    Arr.map(([label, value]) =>
      html.div
        .key(label)
        .children(
          html.dt.class("text-muted-foreground text-xs").children(label),
          html.dd.children(value),
        ),
    ),
  );
  return html.dl
    .class("grid grid-cols-2 gap-x-6 gap-y-2 font-mono text-sm sm:grid-cols-6")
    .children(items);
};

/** @stability experimental */
export const RunSummary = <Msg>({
  html,
  ...run
}: Readonly<{
  html: Html.H<Msg>;
  text: string;
  model: string;
  format: string;
  trace: Trace;
}>): HtmlElement<Msg, "div"> =>
  html.div.class("flex flex-col gap-2").children(
    html.h2
      .attr("aria-live", "polite")
      .class("text-xl font-semibold", isAlarm(run.trace.phase) && "text-destructive")
      .children(labelOf(run.trace.phase)),
    PhaseNotes({ html, text: run.text, phase: run.trace.phase }),
    statList(html, statsOf(run)),
  );
