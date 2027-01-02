import { Array as Arr, Predicate, Schema, pipe } from "effect";

import { plain } from "#/plain/index.ts";
import { TableCell, TableRow, TableRowHead } from "#/table/index.ts";

import type { ListSpec } from "./list-spec.ts";

/** @hime5 plover.query-list.lead */
const LEAD = 1;

const isColumns: Predicate.Refinement<unknown, ListSpec["columns"]> = (
  value,
): value is ListSpec["columns"] => Predicate.isIterable(value) && !Predicate.isString(value);

/**
 * @internal
 */
export const ListRow = plain(
  "PloverListRow",
  Schema.Struct({ item: Schema.Unknown, columns: Schema.declare(isColumns) }),
  (html, { item, columns }) => {
    const [lead, rest] = pipe(columns, Arr.splitAt(LEAD));
    return TableRow(html).children(
      ...pipe(
        lead,
        Arr.map(([name, { cell }]) => TableRowHead(html).key(name).children(cell(html, item))),
      ),
      ...pipe(
        rest,
        Arr.map(([name, { cell, numeric = false, mono = false, wrap = false }]) =>
          TableCell(html, { numeric, mono, wrap }).key(name).children(cell(html, item)),
        ),
      ),
    );
  },
);
