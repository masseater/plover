import {
  Heading,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHead,
} from "@masseater.dev/plover/ui";
import type { HtmlElement } from "@masseater.dev/plover/ui";
import { Array as Arr, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { TITLE, messages } from "#/config/index.ts";
import { rows } from "#/why/results.ts";

/** @hime5 injection-bisect-demo.results.heading-id */
const HEADING_ID = "why-results";

const head = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "thead"> => {
  const ours = TableHead(html).children(messages.text("whyOurs", { product: TITLE }));
  const direct = TableHead(html).children(messages.text("whyDirect"));
  return TableHeader(html).children(TableRow(html).children(TableCell(html), ours, direct));
};

const body = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "tbody"> =>
  TableBody(html).children(
    pipe(
      rows(),
      Arr.map((row) =>
        TableRow(html)
          .key(row.label)
          .children(
            TableRowHead(html).children(row.label),
            TableCell(html, { mono: true }).children(row.ours),
            TableCell(html, { mono: true }).children(row.direct),
          ),
      ),
    ),
  );

/** @stability experimental */
export const Results = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "section"> =>
  Stack(html.section, { gap: "md" }).children(
    Heading(html, { level: 2 }).id(HEADING_ID).children(messages.text("whyResults")),
    Table(html, { labelledBy: HEADING_ID, children: [head(html), body(html)] }),
  );
