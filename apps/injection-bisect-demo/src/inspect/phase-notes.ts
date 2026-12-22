import type { detect } from "@r_masseater/injection-bisect";
import { verbatim } from "@r_masseater/plover";
import { Array as Arr, Match, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { CircleX, FileX, Target } from "lucide";

import { messages } from "#/config/index.ts";
import { gradeOf } from "#/inspection/index.ts";
import type { Grade, Phase } from "#/inspection/index.ts";
import { Note } from "#/ui/index.ts";

type Unreadable = NonNullable<Parameters<typeof detect>[1]["unreadable"]>[number];

type LocalizedText = ReturnType<typeof verbatim>;

const lineOf = ({ name, reason }: Unreadable): LocalizedText =>
  messages.text("unreadLine", { name, reason });

const gradeTextOf = (grade: Grade): LocalizedText =>
  Match.value(grade).pipe(
    Match.discriminatorsExhaustive("status")({
      unknown: () => verbatim(""),
      pending: () => verbatim(""),
      "correct-clean": () => messages.text("correctClean"),
      "false-alarm": () => messages.text("falseAlarm"),
      missed: () => messages.text("missed"),
      found: ({ covered, extra }) => messages.text("foundGrade", { covered, extra }),
    }),
  );

const failureOf = <Msg>(
  html: Html.H<Msg>,
  phase: Phase,
): readonly ReturnType<Html.H<Msg>["p"]["attr"]>[] => {
  if (phase.status !== "failed") {
    return [];
  }
  return [Note({ html, icon: CircleX, text: phase.reason })];
};

const unreadableOf = <Msg>(
  html: Html.H<Msg>,
  phase: Phase,
): readonly ReturnType<Html.H<Msg>["p"]["attr"]>[] => {
  if (phase.status !== "done") {
    return [];
  }
  return pipe(
    phase.detection.unreadable ?? [],
    Arr.map((part) => lineOf(part)),
    Arr.dedupe,
    Arr.map((line) => Note({ html, icon: FileX, text: line }).key(line)),
  );
};

const gradeLineOf = <Msg>({
  html,
  text,
  phase,
}: Readonly<{ html: Html.H<Msg>; text: string; phase: Phase }>): readonly ReturnType<
  Html.H<Msg>["p"]["attr"]
>[] => {
  const grade = gradeOf({ text, phase });
  if (grade.status === "unknown" || grade.status === "pending") {
    return [];
  }
  return [
    Note({ html, icon: Target, text: messages.text("gradeNote", { grade: gradeTextOf(grade) }) }),
  ];
};

/** @stability experimental */
export const PhaseNotes = <Msg>(
  options: Readonly<{ html: Html.H<Msg>; text: string; phase: Phase }>,
): readonly ReturnType<Html.H<Msg>["p"]["attr"]>[] => [
  ...failureOf(options.html, options.phase),
  ...unreadableOf(options.html, options.phase),
  ...gradeLineOf(options),
];
