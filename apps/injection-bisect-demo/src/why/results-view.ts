import { TitledSection } from "@masseater.dev/effect-ui";
import type { HtmlElement } from "@masseater.dev/effect-ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { TITLE, messages } from "#/config/index.ts";
import { rows } from "#/why/results.ts";

/** @hime5 injection-bisect-demo.results.cell */
const CELL = "px-3 py-2 text-start font-medium";

/** @hime5 injection-bisect-demo.results.value */
const VALUE = "px-3 py-2 font-mono whitespace-nowrap";

/** @hime5 injection-bisect-demo.results.focusable */
const FOCUSABLE = "0";

const head = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "thead"> => {
  const ours = messages.text("whyOurs", { product: TITLE });
  const direct = messages.text("whyDirect");
  return html.thead
    .class("bg-muted")
    .children(
      html.tr.children(
        html.td.class(CELL),
        html.th.attr("scope", "col").class(CELL).children(ours),
        html.th.attr("scope", "col").class(CELL).children(direct),
      ),
    );
};

const body = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "tbody"> =>
  html.tbody.children(
    pipe(
      rows(),
      Arr.map((row) =>
        html.tr
          .key(row.label)
          .class("border-t")
          .children(
            html.th
              .attr("scope", "row")
              .class("px-3 py-2 text-start font-normal")
              .children(row.label),
            html.td.class(VALUE).children(row.ours),
            html.td.class(VALUE).children(row.direct),
          ),
      ),
    ),
  );

const table = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  html.section
    .attrs({ "aria-label": messages.text("whyResults"), tabindex: FOCUSABLE })
    .class("overflow-x-auto rounded-lg border")
    .children(html.table.class("w-full text-sm").children(head(html), body(html)));

/** @stability experimental */
export const Results = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  TitledSection({
    html,
    title: messages.text("whyResults"),
    children: [table(html)],
  });
