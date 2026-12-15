import { TextArea, TextOverlay } from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, Option, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { messages } from "#/config/index.ts";
import { InspectMessage } from "#/inspect/inspect-model.ts";
import type { InspectMsg, InspectState } from "#/inspect/inspect-model.ts";
import { MAX_CHARS, piecesOf, traceOf } from "#/inspection/index.ts";
import type { Piece } from "#/inspection/index.ts";

import { highlighted } from "./tone.ts";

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
      highlighted(html.span, { tone: piece.tone, answer: piece.answer })
        .key(String(piece.start))
        .children(piece.text),
    ),
  );
  return html.div.attr("aria-hidden", "true").children(pieces, " ");
};

/** @stability experimental */
export const OverlaidText = ({
  html,
  model,
}: Readonly<{ html: Html.H<InspectMsg>; model: InspectState }>): HtmlElement<InspectMsg, "div"> =>
  TextOverlay(html.div)
    .attr("translate", "no")
    .children(
      overlayOf({ html, model }),
      TextArea(html)
        .attrs({ "aria-label": messages.text("text"), maxlength: String(MAX_CHARS) })
        .value(model.text)
        .on("input", ({ value }) => InspectMessage.EditedText({ text: value })),
    );
