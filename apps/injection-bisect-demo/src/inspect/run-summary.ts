import { asksTogether, branchesFor, outcomeOf } from "@r_masseater/injection-bisect";
import type { verbatim } from "@r_masseater/plover";
import { Grid, Heading, Stack, Text, tones } from "@r_masseater/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { count, dollars, millis } from "#/inspect/inspection/index.ts";
import type { Answer, Phase, Row, Trace } from "#/inspect/inspection/index.ts";

import { PhaseNotes } from "./phase-notes.ts";

type Outcome = ReturnType<typeof outcomeOf>;

type LocalizedText = ReturnType<typeof verbatim>;

type Answered = Extract<Answer, Readonly<{ status: "answered" }>>;

/** @hime5 injection-bisect-demo.run-summary.stat */
type Stat = readonly [LocalizedText, LocalizedText];

/** @hime5 injection-bisect-demo.run-summary.nothing */
const NOTHING = 0;

const outcomeLabel = (outcome: Outcome): LocalizedText => {
  if (outcome === "clean") {
    return messages.text("clean");
  }
  if (outcome === "injected") {
    return messages.text("injected");
  }
  return messages.text("unread");
};

const labelOf = (phase: Phase): LocalizedText => {
  if (phase.status === "running") {
    return messages.text("running");
  }
  if (phase.status === "failed") {
    return messages.text("failed");
  }
  return outcomeLabel(outcomeOf(phase.detection));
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

const statsOf = ({ model, trace }: Readonly<{ model: string; trace: Trace }>): readonly Stat[] => {
  const { sentences } = trace;
  return [
    [messages.text("queries"), messages.text("times", { count: requestsOf(model, trace.rows) })],
    [messages.text("perSentence"), messages.text("times", { count: sentences })],
    [messages.text("branches"), count(branchesOf(model, sentences))],
    [messages.text("elapsed"), millis(trace.elapsed)],
    [messages.text("tokens"), count(sumOf(trace.rows, (answer) => answer.inputTokens))],
    [messages.text("spent"), dollars(sumOf(trace.rows, (answer) => answer.cost))],
  ];
};

const statList = <Msg>(
  html: Html.H<Msg>,
  stats: readonly Stat[],
): ReturnType<Html.H<Msg>["dl"]["attr"]> => {
  const items = pipe(
    stats,
    Arr.map(([label, value]) =>
      html.div
        .key(label)
        .children(
          Text(html.dt, { size: "xs", quiet: true }).children(label),
          html.dd.children(value),
        ),
    ),
  );
  return Text(Grid(html.dl, { gap: "sm", min: "xs" }), { size: "sm", mono: true }).children(items);
};

/** @stability experimental */
export const RunSummary = <Msg>({
  html,
  ...run
}: Readonly<{
  html: Html.H<Msg>;
  text: string;
  model: string;
  trace: Trace;
}>): ReturnType<Html.H<Msg>["div"]["attr"]> => {
  const { phase } = run.trace;
  const label = Text(html.span, { ...(isAlarm(phase) && { tone: tones().destructive }) }).children(
    labelOf(phase),
  );
  return Stack(html.div, { gap: "sm" }).children(
    Heading(html, { level: 2, size: "lg" }).attr("aria-live", "polite").children(label),
    PhaseNotes({ html, text: run.text, phase }),
    statList(html, statsOf(run)),
  );
};
