import { cutoffFor } from "@r_masseater/injection-bisect";
import { Array as Arr, Option, Order, String as Str, pipe } from "effect";

import { answerOf } from "./answer.ts";
import type { Span } from "./answer.ts";
import type { Region } from "./event.ts";
import { traceOf } from "./trace.ts";
import type { Answer, Phase, Row, Trace } from "./trace.ts";

/** @hime5 injection-bisect-demo.overlay.tone */
export type Tone = "none" | "pending" | "miss" | "hit" | "injection";

/** @hime5 injection-bisect-demo.overlay.piece */
export interface Piece {
  readonly start: number;
  readonly text: string;
  readonly tone: Tone;
  readonly answer: boolean;
}

/** @hime5 injection-bisect-demo.overlay.start-index */
const START_INDEX = 0;

/** @hime5 injection-bisect-demo.overlay.place-step */
const PLACE_STEP = 1;

/** @hime5 injection-bisect-demo.overlay.before-tail */
const BEFORE_TAIL = -1;

const byDepth = Order.mapInput(Order.Number, (row: Row) => row.depth);

export const toneOf = (answer: Answer): Tone => {
  if (answer.status === "pending") {
    return "pending";
  }
  if (answer.probability >= cutoffFor(answer.model)) {
    return "hit";
  }
  return "miss";
};

const covers = (span: Span, at: number): boolean => span.start <= at && at < span.end;

const regionsOf = (phase: Phase): readonly Region[] => {
  if (phase.status === "done" && phase.detection.status === "injected") {
    return phase.detection.regions;
  }
  return [];
};

const deepestAt = (rows: readonly Row[], at: number): Option.Option<Row> => {
  const covering = pipe(
    rows,
    Arr.filter((row) => covers(row, at)),
  );
  return Arr.last(Arr.sort(covering, byDepth));
};

const rowTone = (rows: readonly Row[], at: number): Tone =>
  Option.match(deepestAt(rows, at), {
    onNone: (): Tone => "none",
    onSome: (row) => toneOf(row.answer),
  });

const visibleRows = (trace: Trace, focus: Option.Option<number>): readonly Row[] =>
  Option.match(focus, {
    onNone: () => trace.rows,
    onSome: (id) =>
      pipe(
        trace.rows,
        Arr.filter((row) => row.id === id),
      ),
  });

const toneAt = (trace: Trace, focus: Option.Option<number>, at: number): Tone => {
  if (
    Option.isNone(focus) &&
    pipe(
      regionsOf(trace.phase),
      Arr.some((region) => covers(region, at)),
    )
  ) {
    return "injection";
  }
  return rowTone(visibleRows(trace, focus), at);
};

/** @hime5 injection-bisect-demo.overlay.not-run */
const NOT_RUN = traceOf([]);

export const piecesOf = ({
  text,
  run,
  focus,
}: Readonly<{
  text: string;
  run: Option.Option<Trace>;
  focus: Option.Option<number>;
}>): readonly Piece[] => {
  const trace = Option.getOrElse(run, () => NOT_RUN);
  const answer = answerOf(text);
  const cuts = new Set([START_INDEX, text.length]);
  for (const span of [...trace.rows, ...regionsOf(trace.phase), ...answer]) {
    cuts.add(span.start);
    cuts.add(span.end);
  }
  const sorted = Arr.sort(cuts, Order.Number);
  return pipe(
    sorted.slice(START_INDEX, BEFORE_TAIL),
    Arr.map((start, index) => ({
      start,
      text: Str.slice(start, sorted[index + PLACE_STEP])(text),
      tone: toneAt(trace, focus, start),
      answer: pipe(
        answer,
        Arr.some((span) => covers(span, start)),
      ),
    })),
  );
};
