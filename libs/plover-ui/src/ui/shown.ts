import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { traceIdOf } from "@r_masseater/plover-model/server-failures";
import { Array as Arr, Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { HtmlElement } from "#/mark-element/index.ts";
import { FailedState, LoadingState } from "#/page-states/index.ts";
import { EmptyState } from "#/text/index.ts";

/** @stability experimental */
export type Shown<Msg> = View.Content<Msg, unknown> | View.Children<Msg, unknown>;

/** @stability experimental */
export type NotList<Found> = Found extends readonly unknown[]
  ? Readonly<{ "plover shows a list with shownList, which also needs empty": never }>
  : unknown;

const matched = <Msg, Found, Failure, Out>(
  html: Html.H<Msg>,
  result: AsyncResult.AsyncResult<Found, Failure>,
  ready: (found: Found) => Out | HtmlElement<Msg, "div">,
): Out | HtmlElement<Msg, "div"> =>
  AsyncResult.match(result, {
    onInitial: () => LoadingState(html),
    onFailure: ({ cause }) => FailedState(html, { traceId: traceIdOf(cause) }),
    onSuccess: ({ value }) => ready(value),
  });

/** @stability experimental */
export const shown = <Msg, Found, Failure, Out extends Shown<Msg>>(
  html: Html.H<Msg>,
  result: AsyncResult.AsyncResult<Found, Failure> & NotList<Found>,
  ready: (found: Found) => Out,
): Out | HtmlElement<Msg, "div"> => matched(html, result, ready);

/** @stability experimental */
export const shownList = <Msg, Item, Failure, Out extends Shown<Msg>>(
  html: Html.H<Msg>,
  result: AsyncResult.AsyncResult<readonly Item[], Failure>,
  options: Readonly<{
    empty: LocalizedText;
    ready: (items: Arr.NonEmptyReadonlyArray<Item>) => Out;
  }>,
): Out | HtmlElement<Msg, "div"> =>
  matched(html, result, (value) =>
    Arr.match(value, {
      onEmpty: (): Out | HtmlElement<Msg, "div"> => EmptyState(html, { title: options.empty }),
      onNonEmpty: options.ready,
    }),
  );

/** @stability experimental */
export const settled = <Found, Failure>(
  result: AsyncResult.AsyncResult<Found, Failure> & NotList<Found>,
): Option.Option<Found> =>
  AsyncResult.match(result, {
    onInitial: Option.none,
    onFailure: Option.none,
    onSuccess: ({ value }) => Option.some(value),
  });

/** @stability experimental */
export const settledList = <Item, Failure>(
  result: AsyncResult.AsyncResult<readonly Item[], Failure>,
): readonly Item[] =>
  AsyncResult.match(result, {
    onInitial: Arr.empty,
    onFailure: Arr.empty,
    onSuccess: ({ value }) => value,
  });

/** @stability experimental */
export const together = AsyncResult.all;
