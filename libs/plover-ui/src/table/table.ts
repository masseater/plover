import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { Array as Arr, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { flagged, styled } from "#/mark-element/index.ts";
import type { HtmlElement } from "#/mark-element/index.ts";

/** @hime5 plover.design-system.focusable */
const FOCUSABLE = "0";

/**
 * @hime5 plover.design-system.table-label
 * @stability experimental
 */
export type TableLabel =
  | Readonly<{ label: LocalizedText; labelledBy?: never }>
  | Readonly<{ labelledBy: string; label?: never }>;

/** @stability experimental */
export const Table = <Msg>(
  html: Html.H<Msg>,
  options: TableLabel & Readonly<{ children: View.Children<Msg, never> }>,
): HtmlElement<Msg, "div"> =>
  styled(html.div, "table-container", {
    role: "group",
    "aria-label": options.label,
    "aria-labelledby": options.labelledBy,
    tabindex: FOCUSABLE,
  }).children(styled(html.table, "table").children(options.children));

/** @stability experimental */
export const TableHeader = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "thead"> =>
  styled(html.thead, "table-header");

/** @stability experimental */
export const TableBody = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "tbody"> =>
  styled(html.tbody, "table-body");

/** @stability experimental */
export const TableRow = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "tr"> =>
  styled(html.tr, "table-row");

/** @stability experimental */
export const TableHead = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ numeric?: boolean | undefined }> = {},
): HtmlElement<Msg, "th"> =>
  styled(html.th, "table-head", { scope: "col", "data-numeric": flagged(options.numeric) });

/** @stability experimental */
export const TableRowHead = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "th"> =>
  styled(html.th, "table-row-head", { scope: "row" });

/** @stability experimental */
export const TableCell = <Msg>(
  html: Html.H<Msg>,
  options: Readonly<{ numeric?: boolean; mono?: boolean; wrap?: boolean }> = {},
): HtmlElement<Msg, "td"> =>
  styled(html.td, "table-cell", {
    "data-numeric": flagged(options.numeric),
    "data-mono": flagged(options.mono),
    "data-wrap": flagged(options.wrap),
  });

/** @stability experimental */
export const TableCaption = <Msg>(html: Html.H<Msg>): HtmlElement<Msg, "caption"> =>
  styled(html.caption, "table-caption");

/**
 * @hime5 plover.design-system.column-heading
 * @stability experimental
 */
export type ColumnHeading = Readonly<{ key: string; label: LocalizedText; numeric?: boolean }>;

/** @stability experimental */
export const ColumnHeadings = <Msg>(
  html: Html.H<Msg>,
  columns: readonly ColumnHeading[],
): HtmlElement<Msg, "thead"> => {
  const heads = pipe(
    columns,
    Arr.map(({ key, label, numeric }) => TableHead(html, { numeric }).key(key).children(label)),
  );
  return TableHeader(html).children(TableRow(html).children(heads));
};
