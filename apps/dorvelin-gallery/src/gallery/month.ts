import { Array as Arr, DateTime, pipe } from "effect";
import type { Html } from "effect/ui/html";

import type { Built } from "#/gallery/built.ts";

/** @internal */
export interface DateCell<Element> {
  readonly element: Element;
  readonly date: DateTime.Utc;
}

/** @internal */
export interface MonthParts<Msg> {
  readonly title: string;
  readonly weeks: readonly (readonly DateTime.Utc[])[];
  readonly heading: (element: Built<Msg, "h2">) => Built<Msg, "h2">;
  readonly grid: (element: Built<Msg, "table">) => Built<Msg, "table">;
  readonly cell: (cell: DateCell<Built<Msg, "td">>) => Built<Msg, "td">;
  readonly day: (cell: DateCell<Built<Msg, "button">>) => Built<Msg, "button">;
}

const drawnMonth = <Msg>(html: Html.H<Msg>, month: MonthParts<Msg>): Built<Msg, "div"> => {
  const cellOf = (date: DateTime.Utc): Built<Msg, "td"> => {
    const text = String(DateTime.getPartUtc(date, "day"));
    const day = month.day({ element: html.button.children(text), date });
    return month.cell({ element: html.td.children(day), date });
  };
  const rows = pipe(
    month.weeks,
    Arr.map((week) => html.tr.children(...pipe(week, Arr.map(cellOf)))),
  );
  const title = month.heading(html.h2.children(month.title));
  const body = html.tbody.children(...rows);
  return html.div.children(title, month.grid(html.table.children(body)));
};

/** @internal */
export const drawnMonths = <Msg>(
  html: Html.H<Msg>,
  months: readonly MonthParts<Msg>[],
): Built<Msg, "div"> => {
  const drawn = pipe(
    months,
    Arr.map((month) => drawnMonth(html, month)),
  );
  return html.div.children(...drawn);
};
