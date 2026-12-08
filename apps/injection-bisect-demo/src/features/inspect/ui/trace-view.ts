import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, String as Str, pipe } from "effect";
import type { Html } from "effect/ui/html";

import type { InspectMsg } from "#/features/inspect/model/inspect-model.ts";
import { COPY } from "#/shared/config/index.ts";
import type { Trace } from "#/shared/inspection/index.ts";

import { Legend } from "./legend.ts";
import { TraceRow } from "./trace-row.ts";

const MIN_SPAN = 1;

const rowsOf = ({
  html,
  text,
  trace,
}: Readonly<{ html: Html.H<InspectMsg>; text: string; trace: Trace }>): readonly HtmlElement<
  InspectMsg,
  "li"
>[] =>
  pipe(
    trace.rows,
    Arr.map((row) =>
      TraceRow({
        html,
        row,
        excerpt: Str.slice(row.start, row.end)(text),
        total: Math.max(trace.elapsed, MIN_SPAN),
      }),
    ),
  );

/** @stability experimental */
export const TraceView = ({
  html,
  text,
  trace,
}: Readonly<{ html: Html.H<InspectMsg>; text: string; trace: Trace }>): HtmlElement<
  InspectMsg,
  "div"
> =>
  html.div
    .class("flex flex-col gap-2")
    .children(
      html.h2.class("text-lg font-semibold").children(COPY.trace),
      Legend(html),
      html.ol.class("flex flex-col").attr("role", "list").children(rowsOf({ html, text, trace })),
    );
