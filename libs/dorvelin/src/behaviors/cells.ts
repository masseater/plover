import {
  Effect,
  Array as Arr,
  Number as Num,
  Option,
  Predicate,
  Schema,
  String as Str,
  pipe,
} from "effect";
import { UiSchema } from "effect/ui";

import { behavior } from "#/behavior.ts";
import type { Attached } from "#/behavior.ts";
import { held } from "#/motion/index.ts";
import { LOWEST_ALLOWED, PLACE_STEP, SINGLE_UNIT, START_INDEX } from "#/numbers.ts";

import { markedBy } from "./connect.ts";
import { MAIN_BUTTON, arrowOf } from "./drag.ts";

/** @hime5 dorvelin.behaviors.primary-held */
const PRIMARY_HELD = 1;

/** @hime5 dorvelin.behaviors.cell-attribute */
const CELL = "data-cell";

/**
 * @hime5 dorvelin.behaviors.cell
 * @stability experimental
 */
export const Cell = Schema.Struct({ row: Schema.Finite, column: Schema.Finite });

/** @stability experimental */
export const cellSchema = (): typeof Cell => Cell;

/**
 * @hime5 dorvelin.behaviors.cell-range
 * @stability experimental
 */
export const CellRange = Schema.Struct({ anchor: Cell, focus: Cell });

/** @stability experimental */
export const cellRangeSchema = (): typeof CellRange => CellRange;

/** @stability experimental */
export type AnyCell = typeof Cell.Type;

/** @stability experimental */
export type AnyRange = typeof CellRange.Type;

/**
 * @hime5 dorvelin.behaviors.cells-told
 * @stability experimental
 */
export const CellsTold = UiSchema.TaggedEnum({
  Selected: { range: Schema.NullOr(CellRange) },
  Copied: { text: Schema.String },
});

/** @stability experimental */
export const cellsEvents = (): typeof CellsTold => CellsTold;

/** @hime5 dorvelin.behaviors.cells-args */
const CellsArgs = {
  rows: Schema.Finite,
  columns: Schema.Finite,
  range: Schema.NullOr(CellRange),
};

type AttachedCells = Attached<
  Readonly<{ rows: number; columns: number; range: AnyRange | null }>,
  typeof CellsTold.Type
>;

/** @stability experimental */
export const cellMark = ({ row, column }: AnyCell): string => `${row},${column}`;

const cellAt = (target: EventTarget | null): Option.Option<AnyCell> =>
  pipe(
    markedBy(target, CELL),
    Option.map((mark) => {
      const [row, column = START_INDEX] = pipe(Str.split(mark, ","), Arr.map(Number));
      return { row, column };
    }),
  );

/** @stability experimental */
export const cellBounds = ({
  anchor,
  focus,
}: AnyRange): {
  readonly top: number;
  readonly bottom: number;
  readonly left: number;
  readonly right: number;
} => ({
  top: Math.min(anchor.row, focus.row),
  bottom: Math.max(anchor.row, focus.row),
  left: Math.min(anchor.column, focus.column),
  right: Math.max(anchor.column, focus.column),
});

/** @stability experimental */
export const isInRange = (range: AnyRange | null, { row, column }: AnyCell): boolean => {
  if (Predicate.isNull(range)) {
    return false;
  }
  const { top, bottom, left, right } = cellBounds(range);
  const inRows = Num.between(row, { minimum: top, maximum: bottom });
  return inRows && Num.between(column, { minimum: left, maximum: right });
};

/** @hime5 dorvelin.behaviors.needs-quotes */
const NEEDS_QUOTES = /["\t\n\r]/u;

const quoted = (text: string): string => {
  if (NEEDS_QUOTES.test(text)) {
    return `"${pipe(text, Str.replaceAll('"', '""'))}"`;
  }
  return text;
};

/** @stability experimental */
export const tsvOf = (range: AnyRange, textAt: (cell: AnyCell) => string): string => {
  const { top, bottom, left, right } = cellBounds(range);
  return pipe(
    Arr.range(top, bottom),
    Arr.map((row) =>
      pipe(
        Arr.range(left, right),
        Arr.map((column) => quoted(textAt({ row, column }))),
        Arr.join("\t"),
      ),
    ),
    Arr.join("\n"),
  );
};

const cellIn = (node: HTMLElement, cell: AnyCell): Option.Option<HTMLElement> => {
  const found = node.querySelector(`[${CELL}="${cellMark(cell)}"]`);
  return Option.liftPredicate(found, (element) => element instanceof HTMLElement);
};

const focusCell = (node: HTMLElement, cell: AnyCell): Effect.Effect<void> =>
  Effect.sync(() => {
    pipe(
      cellIn(node, cell),
      Option.map((element) => {
        element.tabIndex = -PLACE_STEP;
        element.focus();
        return element;
      }),
    );
  });

const selecting = (
  range: AnyRange | null,
  focus: AnyCell,
  extending: boolean,
): typeof CellsTold.Type => {
  const anchor = pipe(
    Option.fromNullOr(range),
    Option.filter(() => extending),
    Option.match({ onNone: () => focus, onSome: (selected) => selected.anchor }),
  );
  return CellsTold.Selected({ range: { anchor, focus } });
};

const byPointer = ({ node, signal, latest, tell, run }: AttachedCells): Effect.Effect<void> =>
  Effect.sync(() => {
    const select = (event: PointerEvent, extending: boolean): void => {
      pipe(
        cellAt(node.ownerDocument.elementFromPoint(event.clientX, event.clientY)),
        Option.map((cell) => {
          tell(selecting(latest().range, cell, extending));
          return cell;
        }),
      );
    };
    node.addEventListener(
      "pointerdown",
      (event) => {
        if (event.button === MAIN_BUTTON) {
          select(event, event.shiftKey);
          pipe(
            cellAt(event.target),
            Option.map((cell) => {
              event.preventDefault();
              run(focusCell(node, cell));
              return cell;
            }),
          );
        }
      },
      { signal },
    );
    node.addEventListener(
      "pointermove",
      (event) => {
        if (event.buttons === PRIMARY_HELD && event.pointerType !== "touch") {
          event.preventDefault();
          select(event, true);
        }
      },
      { signal },
    );
  });

const byKeys = (attached: AttachedCells): Effect.Effect<void> =>
  Effect.sync(() => {
    const { node, signal, latest, tell, run } = attached;
    const select = (event: KeyboardEvent, cell: AnyCell): void => {
      event.preventDefault();
      run(focusCell(node, cell));
      tell(selecting(latest().range, cell, event.shiftKey));
    };
    const everything = (event: KeyboardEvent): void => {
      const { rows, columns } = latest();
      event.preventDefault();
      const focus = { row: rows - PLACE_STEP, column: columns - PLACE_STEP };
      const range = { anchor: { row: START_INDEX, column: START_INDEX }, focus };
      tell(CellsTold.Selected({ range }));
    };
    node.addEventListener(
      "keydown",
      (event) => {
        const { rows, columns, range } = latest();
        const current = pipe(
          cellAt(event.target),
          Option.orElse(() =>
            pipe(
              Option.fromNullOr(range),
              Option.map(({ focus }) => focus),
            ),
          ),
          Option.getOrElse(() => ({ row: -PLACE_STEP, column: -PLACE_STEP })),
        );
        if (event.key === "a" && (event.ctrlKey || event.metaKey)) {
          everything(event);
        }
        pipe(
          arrowOf(event, SINGLE_UNIT),
          Option.map(({ dx, dy }) => {
            select(event, {
              row: held(current.row + Math.sign(dy), LOWEST_ALLOWED, rows - PLACE_STEP),
              column: held(current.column + Math.sign(dx), LOWEST_ALLOWED, columns - PLACE_STEP),
            });
            return current;
          }),
        );
      },
      { signal },
    );
  });

const copying = ({ node, signal, latest, tell }: AttachedCells): Effect.Effect<void> =>
  Effect.sync(() => {
    const textAt = (cell: AnyCell): string =>
      pipe(
        cellIn(node, cell),
        Option.map(({ textContent }) => textContent),
        Option.getOrElse(() => ""),
      );
    node.addEventListener(
      "copy",
      (event) => {
        const range = Option.fromNullOr(latest().range);
        pipe(
          Option.all([range, Option.fromNullOr(event.clipboardData)]),
          Option.map(([copied, clipboard]) => {
            const text = tsvOf(copied, textAt);
            event.preventDefault();
            clipboard.setData("text/plain", text);
            tell(CellsTold.Copied({ text }));
            return text;
          }),
        );
      },
      { signal },
    );
  });

/** @stability experimental */
export const TrackCells = behavior<typeof CellsTold.Type>()(
  "DorvelinTrackCells",
  CellsArgs,
  (attached) =>
    Effect.gen(function* attach() {
      attached.node.style.userSelect = "none";
      yield* byPointer(attached);
      yield* byKeys(attached);
      yield* copying(attached);
    }),
);
