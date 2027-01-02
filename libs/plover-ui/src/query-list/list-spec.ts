import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import type { Option } from "effect";
import { Predicate, Schema } from "effect";
import type { AsyncResult } from "effect/reactivity";
import type { Component, Query, Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { FormSpec } from "#/argument-fields/index.ts";

/** @internal */
export interface Column<Item> {
  readonly label: LocalizedText;
  readonly numeric?: boolean;
  readonly mono?: boolean;
  readonly wrap?: boolean;
  readonly cell: (
    html: Html.H<never>,
    item: Item,
  ) => LocalizedText | View.Content<never> | View.Children<never, never>;
}

/** @internal */
export type Listed<Found extends Query.InfiniteQuery.Any, Failure> = AsyncResult.AsyncResult<
  Component.InfiniteData<Found>,
  Failure
>;

/**
 * @hime5 plover.query-list.list-spec
 * @internal
 */
export interface ListSpec {
  readonly result: Listed<Query.InfiniteQuery.Any, unknown>;
  readonly keyOf: (item: unknown) => string;
  readonly route: Router.Routes["Type"];
  readonly sort: Option.Option<string>;
  readonly sortable: readonly string[];
  readonly label: LocalizedText;
  readonly empty: LocalizedText;
  readonly columns: readonly (readonly [string, Column<unknown>])[];
  readonly filters: FormSpec;
  readonly filtered: boolean;
}

const isListSpec: Predicate.Refinement<unknown, ListSpec> = (value): value is ListSpec =>
  Predicate.hasProperty(value, "result") && Predicate.hasProperty(value, "columns");

/**
 * @hime5 plover.query-list.list-spec-schema
 * @internal
 */
export const ListSpecSchema = Schema.declare(isListSpec);
