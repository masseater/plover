import { TitledSection } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { COPY } from "#/why/copy.ts";
import { ROWS } from "#/why/results.ts";

/** @hime5 injection-bisect-demo.results.cell */
const CELL = "px-3 py-2 text-left font-medium";

/** @hime5 injection-bisect-demo.results.value */
const VALUE = "px-3 py-2 font-mono whitespace-nowrap";

/** @hime5 injection-bisect-demo.results.focusable */
const FOCUSABLE = "0";

const head = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "thead"> =>
  html.thead
    .class("bg-muted")
    .children(
      html.tr.children(
        html.td.class(CELL).children(COPY.results.corner),
        html.th.attr("scope", "col").class(CELL).children(COPY.results.ours),
        html.th.attr("scope", "col").class(CELL).children(COPY.results.direct),
      ),
    );

const body = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "tbody"> =>
  html.tbody.children(
    pipe(
      ROWS,
      Arr.map((row) =>
        html.tr
          .key(row.label)
          .class("border-t")
          .children(
            html.th
              .attr("scope", "row")
              .class("px-3 py-2 text-left font-normal")
              .children(row.label),
            html.td.class(VALUE).children(row.ours),
            html.td.class(VALUE).children(row.direct),
          ),
      ),
    ),
  );

const table = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  html.section
    .attrs({ "aria-label": COPY.results.title, tabindex: FOCUSABLE })
    .class("overflow-x-auto rounded-lg border")
    .children(html.table.class("w-full text-sm").children(head(html), body(html)));

/** @stability experimental */
export const Results = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  TitledSection({
    html,
    title: COPY.results.title,
    children: [table(html)],
  });
