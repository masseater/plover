import { Array as Arr, Number as Num, Option, Order, pipe } from "effect";

import { AFTER_HEAD, NO_AMOUNT, at, indices } from "#/arithmetic/index.ts";

/** @hime5 plover.plover-act.solve.row */
type Row = readonly number[];

/** @hime5 plover.plover-act.solve.singular */
const SINGULAR = 1e-9;

const columnsOf = (rows: readonly Row[], values: Row): readonly Row[] => {
  const width = pipe(Arr.head(rows), Option.match({ onNone: () => NO_AMOUNT, onSome: Arr.length }));
  const column = (index: number): Row =>
    pipe(
      rows,
      Arr.map((row) => at(row, index)),
    );
  return [...pipe(indices(width), Arr.map(column)), values];
};

const product = (left: Row, right: Row): number =>
  Num.sumAll(Arr.zipWith(left, right, (one, other) => one * other));

const normalOf = (rows: readonly Row[], values: Row): readonly Row[] => {
  const columns = columnsOf(rows, values);
  return pipe(
    columns,
    Arr.dropRight(AFTER_HEAD),
    Arr.map((own) =>
      pipe(
        columns,
        Arr.map((other) => product(own, other)),
      ),
    ),
  );
};

const cleared =
  (pivot: Row, column: number) =>
  (row: Row): Row => {
    const share = at(row, column) / at(pivot, column);
    return Arr.zipWith(row, pivot, (value, taken) => value - share * taken);
  };

const reduced = (matrix: readonly Row[], column: number): Option.Option<readonly Row[]> => {
  const [done, rest] = pipe(matrix, Arr.splitAt(column));
  const ordered = pipe(
    rest,
    Arr.sortWith((row) => -Math.abs(at(row, column)), Order.Number),
  );
  return pipe(
    Arr.head(ordered),
    Option.filter((pivot) => Math.abs(at(pivot, column)) >= SINGULAR),
    Option.map((pivot) => [
      ...pipe(done, Arr.map(cleared(pivot, column))),
      pivot,
      ...pipe(ordered, Arr.drop(AFTER_HEAD), Arr.map(cleared(pivot, column))),
    ]),
  );
};

/** @internal */
export const leastSquares = (rows: readonly Row[], values: Row): Option.Option<Row> => {
  const start = normalOf(rows, values);
  let matrix = Option.some(start);
  for (const column of indices(start.length)) {
    matrix = pipe(
      matrix,
      Option.flatMap((found) => reduced(found, column)),
    );
  }
  return pipe(matrix, Option.map(Arr.map((row, index) => at(row, start.length) / at(row, index))));
};
