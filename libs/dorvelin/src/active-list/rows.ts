import { Array as Arr, Option, Schema, pipe } from "effect";
import { ListNavigation, Typeahead } from "effect/ui/kit";
import type { SelectItem } from "effect/ui/kit";

import { LOWEST_ALLOWED, PLACE_STEP, START_INDEX } from "#/numbers.ts";

/** @internal */
export type Row = typeof SelectItem.Type;

/**
 * @hime5 dorvelin.active-list.model
 * @internal
 */
export const ActiveModel = Schema.Struct({
  active: Schema.NullOr(Schema.String),
  anchor: Schema.NullOr(Schema.String),
  typing: Typeahead.State,
});

/** @internal */
export type Active = typeof ActiveModel.Type;

/**
 * @hime5 dorvelin.active-list.resting
 * @internal
 */
export const RESTING: Active = {
  active: Option.getOrNull(Option.none<string>()),
  anchor: Option.getOrNull(Option.none<string>()),
  typing: Typeahead.initial,
};

/** @hime5 dorvelin.active-list.page */
const PAGE = 10;

/** @internal */
export const enabledRows = (rows: readonly Row[]): readonly Row[] =>
  pipe(rows, Arr.filter(ListNavigation.available));

/** @internal */
export const isClosed = (
  rows: readonly Pick<Row, "value" | "disabled">[],
  value: string,
): boolean =>
  pipe(
    rows,
    Arr.some((row) => row.value === value && row.disabled === true),
  );

const placeOf = (rows: readonly Row[], value: string | null): number =>
  pipe(
    rows,
    Arr.findFirstIndex((row) => row.value === value),
    Option.getOrElse(() => -PLACE_STEP),
  );

/** @internal */
export const shownActive = (
  rows: readonly Row[],
  active: string | null,
  picked: readonly string[],
): Option.Option<string> => {
  const enabled = enabledRows(rows);
  const named = (value: string | null): Option.Option<Row> =>
    pipe(
      enabled,
      Arr.findFirst((row) => row.value === value),
    );
  return pipe(
    named(active),
    Option.orElse(() =>
      pipe(
        enabled,
        Arr.findFirst((row) => Arr.contains(picked, row.value)),
      ),
    ),
    Option.orElse(() => Arr.head(enabled)),
    Option.map(({ value }) => value),
  );
};

/**
 * @hime5 dorvelin.active-list.stepping
 * @internal
 */
export interface Stepping extends Pick<ListNavigation.TargetOptions, "orientation" | "rtl"> {
  readonly from: string | null;
  readonly key: string;
}

/** @internal */
export const steppedTo = (
  rows: readonly Row[],
  { from, key, ...options }: Stepping,
): Option.Option<string> => {
  const enabled = enabledRows(rows);
  const at = placeOf(enabled, from);
  const last = Arr.length(enabled) - PLACE_STEP;
  const pages: Readonly<Record<string, number>> = {
    PageDown: Math.min(at + PAGE, last),
    PageUp: Math.max(at - PAGE, LOWEST_ALLOWED),
  };
  return pipe(
    Option.fromUndefinedOr(pages[key]),
    Option.orElse(() =>
      Option.fromUndefinedOr(ListNavigation.target(key, { ...options, at, last, loop: "none" })),
    ),
    Option.flatMap((place) => Arr.get(enabled, place)),
    Option.map(({ value }) => value),
  );
};

/** @internal */
export const typedTo = (
  rows: readonly Row[],
  { active, typing }: Active,
  key: string,
): { readonly typing: Typeahead.State; readonly active: string | null } => {
  const { state, index } = Typeahead.step(typing, key, rows, placeOf(rows, active));
  return {
    typing: state,
    active: pipe(
      Arr.get(rows, index),
      Option.map(({ value }) => value),
      Option.getOrElse(() => active),
    ),
  };
};

/** @internal */
export const between = (
  rows: readonly Row[],
  from: string | null,
  to: string,
): readonly string[] => {
  const end = placeOf(rows, to);
  const start = pipe(
    Option.some(placeOf(rows, from)),
    Option.filter((place) => place >= START_INDEX),
    Option.getOrElse(() => end),
  );
  return pipe(
    rows,
    Arr.take(Math.max(start, end) + PLACE_STEP),
    Arr.drop(Math.min(start, end)),
    enabledRows,
    Arr.map(({ value }) => value),
  );
};

/** @internal */
export const switched = (values: readonly string[], value: string): readonly string[] => {
  if (Arr.contains(values, value)) {
    return pipe(
      values,
      Arr.filter((held) => held !== value),
    );
  }
  return pipe(values, Arr.append(value));
};

/**
 * @hime5 dorvelin.active-list.picking
 * @internal
 */
export interface Picking {
  readonly value: string;
  readonly extend: boolean;
  readonly anchor?: string | null;
}
