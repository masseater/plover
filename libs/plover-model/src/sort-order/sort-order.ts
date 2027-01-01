import { Array as Arr, Effect, Schema, String as Str, pipe } from "effect";

/** @hime5 plover.sort-order.descending */
const DESCENDING = "-";

type Sort<Column extends string> = Column | `-${Column}`;

const bothWays = <Column extends string>(column: Column): readonly [Column, `-${Column}`] => [
  column,
  `${DESCENDING}${column}`,
];

/** @stability experimental */
export const sortBy = <const Column extends string>(
  columns: Arr.NonEmptyReadonlyArray<Column>,
  initial: NoInfer<Sort<Column>>,
): Schema.withDecodingDefaultKey<Schema.Literals<readonly Sort<Column>[]>> => {
  const offered: readonly Sort<Column>[] = pipe(columns, Arr.flatMap(bothWays));
  return pipe(Schema.Literals(offered), Schema.withDecodingDefaultKey(Effect.succeed(initial)));
};

/** @internal */
export type SortColumn<Given> = Given extends `-${infer Column}` ? Column : Given;

/** @stability experimental */
export function readSort<const Given extends string>(
  sort: Given,
): Readonly<{ column: SortColumn<Given>; descending: boolean }>;
export function readSort(sort: string): Readonly<{ column: string; descending: boolean }> {
  const descending = pipe(sort, Str.startsWith(DESCENDING));
  if (descending) {
    return { column: pipe(sort, Str.slice(DESCENDING.length)), descending };
  }
  return { column: sort, descending };
}

/** @internal */
export const otherWay = (current: string, column: string): string => {
  if (current === column) {
    return `${DESCENDING}${column}`;
  }
  return column;
};
