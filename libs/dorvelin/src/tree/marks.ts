import { Array as Arr, Option, Predicate, pipe } from "effect";
import type { Html } from "effect/ui/html";

import { readKey } from "#/active-list/index.ts";
import type { RowMove } from "#/behaviors/index.ts";
import { spoken, truth, when } from "#/flag.ts";

import type { TreeRow } from "./rows.ts";
import { TreeEvents, TreeMessage } from "./state.ts";
import type { Event, Props, TreeModel } from "./state.ts";

const rowNamed = (rows: readonly TreeRow[], value: string): Option.Option<TreeRow> =>
  pipe(
    rows,
    Arr.findFirst((row) => row.value === value),
  );

/**
 * @hime5 dorvelin.tree.spoken
 * @internal
 */
export type Spoken = ReturnType<typeof truth> | undefined;

/** @hime5 dorvelin.tree.check-states */
const CHECK_STATES = {
  all: truth(true),
  some: "mixed",
  none: truth(false),
} as const satisfies Readonly<Record<TreeRow["check"], string>>;

/**
 * @hime5 dorvelin.tree.row-state
 * @internal
 */
export type RowState = Readonly<
  Partial<
    Record<"aria-level" | "aria-posinset" | "aria-setsize", string> &
      Record<"aria-expanded" | "aria-selected" | "aria-disabled" | "aria-busy", Spoken> &
      Record<"aria-checked", (typeof CHECK_STATES)[TreeRow["check"]]>
  >
>;

const stateOf = (
  { value = [], checked, loading = [], disabled }: Props,
  row: TreeRow,
): RowState => {
  const isPicked = Arr.contains(value, row.value);
  const isChecking = Predicate.isNotUndefined(checked);
  return {
    "aria-level": String(row.level),
    "aria-posinset": String(row.position),
    "aria-setsize": String(row.count),
    ...when(row.branch, { "aria-expanded": truth(row.open) }),
    ...when(!isChecking, { "aria-selected": truth(isPicked) }),
    ...when(isChecking, { "aria-checked": CHECK_STATES[row.check] }),
    ...spoken({
      "aria-disabled": row.disabled || disabled === true,
      "aria-busy": Arr.contains(loading, row.value),
    }),
  };
};

/** @internal */
export const rowState = (props: Props, rows: readonly TreeRow[], value: string): RowState =>
  pipe(
    rowNamed(rows, value),
    Option.map((row) => stateOf(props, row)),
    Option.getOrElse(() => ({})),
  );

/** @internal */
export const levelStyle = (
  rows: readonly TreeRow[],
  value: string,
): Readonly<Record<"--tree-level", string>> =>
  pipe(
    rowNamed(rows, value),
    Option.map(({ level }) => ({ "--tree-level": String(level) })),
    Option.getOrElse(() => ({ "--tree-level": "1" })),
  );

/** @internal */
export const isOpen = (props: Props, rows: readonly TreeRow[], value: string): boolean =>
  props.disabled !== true &&
  pipe(
    rowNamed(rows, value),
    Option.exists((row) => !row.disabled),
  );

/** @internal */
export const droppedOn = ({ drop }: typeof TreeModel.Type, value: string): Option.Option<string> =>
  pipe(
    Option.fromNullOr(drop),
    Option.filter(({ target }) => target === value),
    Option.map(({ place }) => place),
  );

/** @internal */
export const movedEvents = ({ phase, id, target, place }: typeof RowMove.Type): readonly Event[] =>
  pipe(
    Option.fromNullOr(target),
    Option.filter(() => phase === "end"),
    Option.map((onto) => TreeEvents.Moved({ id, target: onto, place })),
    Option.toArray,
  );

/** @internal */
export const dropShown = (move: typeof RowMove.Type): Option.Option<typeof RowMove.Type> =>
  Option.liftPredicate(move, ({ phase }) => phase === "start" || phase === "move");

/** @internal */
export const readTreeKey =
  (props: Props, typing: (typeof TreeModel.Type)["typing"], rtl: boolean) =>
  (event: Html.KeyPayload): typeof TreeMessage.Type | undefined =>
    pipe(
      readKey(event, {
        typing,
        multiple: props.multiple === true,
        orientation: "vertical",
        sideways: true,
      }),
      Option.filter(() => props.disabled !== true),
      Option.map((press) => TreeMessage.Keyed({ press, rtl })),
      Option.getOrUndefined,
    );
