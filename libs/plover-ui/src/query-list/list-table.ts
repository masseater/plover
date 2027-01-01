import { Array as Arr, pipe } from "effect";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import { Table, TableBody, TableHeader, TableRow } from "#/table/index.ts";
import { EmptyState } from "#/text/index.ts";

import { listHeading } from "./list-heading.ts";
import type { ListMessage } from "./list-message.ts";
import { ListRow } from "./list-row.ts";
import type { ListSpec } from "./list-spec.ts";

const busyWhen = (waiting: boolean): Readonly<{ "aria-busy"?: "true" }> => {
  if (waiting) {
    return { "aria-busy": "true" };
  }
  return {};
};

/** @internal */
export const ListTable = (
  html: Html.H<typeof ListMessage.Type>,
  spec: ListSpec,
  shown: Readonly<{ items: readonly unknown[]; columns: ListSpec["columns"] }>,
): View.Content<typeof ListMessage.Type> => {
  const { items, columns } = shown;
  if (Arr.isReadonlyArrayEmpty(items)) {
    return EmptyState(html, { title: spec.empty });
  }
  const headings = pipe(columns, Arr.map(listHeading(html, spec)));
  const rows = pipe(
    items,
    Arr.map((item) => ListRow(html, { key: spec.keyOf(item), props: { item, columns } })),
  );
  return Table(html, {
    label: spec.label,
    children: [
      TableHeader(html).children(TableRow(html).children(headings)),
      TableBody(html).children(rows),
    ],
  }).attrs(busyWhen(spec.result.waiting));
};
