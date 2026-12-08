import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { InspectMessage } from "#/features/inspect/model/inspect-model.ts";
import type { InspectMsg, InspectState } from "#/features/inspect/model/inspect-model.ts";
import { COPY } from "#/shared/config/index.ts";
import { MAX_CHARS, piecesOf, traceOf } from "#/shared/inspection/index.ts";
import type { Piece } from "#/shared/inspection/index.ts";

import { ANSWER_CLASS, TONE_CLASS } from "./tone.ts";

const LAYER =
  "col-start-1 row-start-1 min-h-40 w-full rounded-md border px-3 py-2 text-base leading-relaxed break-words whitespace-pre-wrap md:text-sm";

const FIELD =
  "resize-none overflow-hidden border-input bg-transparent shadow-xs transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50";

const piecesFor = ({ text, run, focus }: InspectState): readonly Piece[] =>
  piecesOf({
    text,
    run: pipe(
      run,
      Option.filter((started) => started.text === text),
      Option.map(({ events }) => traceOf(events)),
    ),
    focus,
  });

const overlayOf = ({
  html,
  model,
}: Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>): HtmlElement<InspectMsg, "div"> => {
  const pieces = pipe(
    piecesFor(model),
    Arr.map((piece) =>
      html.span
        .key(String(piece.start))
        .class(TONE_CLASS[piece.tone], piece.answer && ANSWER_CLASS)
        .children(piece.text),
    ),
  );
  return html.div
    .attr("aria-hidden", "true")
    .class(LAYER, "border-transparent text-transparent")
    .children(pieces, " ");
};

/** @stability experimental */
export const OverlaidText = ({
  html,
  model,
}: Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>): HtmlElement<InspectMsg, "div"> =>
  html.div
    .attr("data-slot", "highlight-textarea")
    .class("grid")
    .children(
      overlayOf({ html, model }),
      html.textarea
        .class(LAYER, FIELD)
        .attrs({ "aria-label": COPY.text, maxlength: String(MAX_CHARS) })
        .value(model.text)
        .on("input", ({ value }) => InspectMessage.EditedText({ text: value })),
    );
