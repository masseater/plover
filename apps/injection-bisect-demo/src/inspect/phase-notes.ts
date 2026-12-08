import type { HtmlElement } from "@masseater.dev/effect-ui";
import type { Unreadable } from "@r_masseater/injection-bisect";
import { Array as Arr, Match, pipe } from "effect";
import type { Html } from "effect/ui/html";
import { CircleX, FileX, Target } from "lucide";

import { COPY } from "#/config/index.ts";
import { gradeOf } from "#/inspection/index.ts";
import type { Grade, Phase } from "#/inspection/index.ts";
import { Note } from "#/ui/index.ts";

/** @hime5 injection-bisect-demo.phase-notes.space */
const SPACE = "　";

const lineOf = ({ name, reason }: Unreadable): string => `${name}${SPACE}${reason}`;

const gradeTextOf = (grade: Grade): string =>
  Match.value(grade).pipe(
    Match.discriminatorsExhaustive("status")({
      unknown: () => "",
      pending: () => "",
      "correct-clean": () => COPY.correctClean,
      "false-alarm": () => COPY.falseAlarm,
      missed: () => COPY.missed,
      found: ({ covered, extra }) =>
        `${COPY.covered} ${covered}%${SPACE}${COPY.extra} ${extra}${COPY.chars}`,
    }),
  );

const failureOf = <Msg>(html: Html.H<Msg>, phase: Phase): readonly HtmlElement<Msg, "p">[] => {
  if (phase.status !== "failed") {
    return [];
  }
  return [Note({ html, icon: CircleX, text: phase.reason })];
};

const unreadableOf = <Msg>(html: Html.H<Msg>, phase: Phase): readonly HtmlElement<Msg, "p">[] => {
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
}: Readonly<{ html: Html.H<Msg>; text: string; phase: Phase }>): readonly HtmlElement<
  Msg,
  "p"
>[] => {
  const grade = gradeOf({ text, phase });
  if (grade.status === "unknown" || grade.status === "pending") {
    return [];
  }
  return [Note({ html, icon: Target, text: `${COPY.answer}${SPACE}${gradeTextOf(grade)}` })];
};

/** @stability experimental */
export const PhaseNotes = <Msg>(
  options: Readonly<{ html: Html.H<Msg>; text: string; phase: Phase }>,
): readonly HtmlElement<Msg, "p">[] => [
  ...failureOf(options.html, options.phase),
  ...unreadableOf(options.html, options.phase),
  ...gradeLineOf(options),
];
