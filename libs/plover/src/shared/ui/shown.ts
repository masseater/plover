import { Array as Arr, Option } from "effect";
import type { Cause } from "effect";
import { AsyncResult } from "effect/reactivity";

/** @stability experimental */
export type Waiting<Failure, Out> = Readonly<{
  loading: () => Out;
  failed: (cause: Cause.Cause<Failure>) => Out;
}>;

/** @stability experimental */
export type NotList<Found> = Found extends readonly unknown[]
  ? Readonly<{ "plover shows a list with shownList, which also needs empty": never }>
  : unknown;

/** @stability experimental */
export const shown = <Found, Failure, Out>(
  result: AsyncResult.AsyncResult<Found, Failure> & NotList<Found>,
  { loading, failed, ready }: Waiting<Failure, Out> & Readonly<{ ready: (found: Found) => Out }>,
): Out =>
  AsyncResult.match(result, {
    onInitial: loading,
    onFailure: ({ cause }) => failed(cause),
    onSuccess: ({ value }) => ready(value),
  });

/** @stability experimental */
export const shownList = <Item, Failure, Out>(
  result: AsyncResult.AsyncResult<readonly Item[], Failure>,
  {
    loading,
    failed,
    empty,
    ready,
  }: Waiting<Failure, Out> &
    Readonly<{ empty: () => Out; ready: (items: Arr.NonEmptyReadonlyArray<Item>) => Out }>,
): Out =>
  AsyncResult.match(result, {
    onInitial: loading,
    onFailure: ({ cause }) => failed(cause),
    onSuccess: ({ value }) =>
      Arr.match(value, {
        onEmpty: empty,
        onNonEmpty: ready,
      }),
  });

/** @stability experimental */
export const settled = <Found, Failure>(
  result: AsyncResult.AsyncResult<Found, Failure> & NotList<Found>,
): Option.Option<Found> =>
  shown(result, { loading: Option.none, failed: Option.none, ready: Option.some });

/** @stability experimental */
export const together = AsyncResult.all;
