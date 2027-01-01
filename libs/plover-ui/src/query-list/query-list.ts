import type { LocalizedText } from "@r_masseater/plover-model/i18n";
import { itemKeyOf } from "@r_masseater/plover-model/remote-service";
import { Option, Record as Rec } from "effect";
import type { Query, Router, View } from "effect/ui";
import type { Html } from "effect/ui/html";

import type { Column, ListSpec, Listed } from "./list-spec.ts";
import { ListView } from "./list-view.ts";
import { readSearch } from "./read-search.ts";
import type { Filters, SortedBy } from "./search-fields.ts";

/** @stability experimental */
export function QueryList<
  Msg,
  Found extends Query.InfiniteQuery.Any,
  Routes extends Router.Routes,
  Shown extends Routes["Type"],
>(
  html: Html.H<Msg>,
  options: Readonly<{
    query: Found;
    result: Listed<Found, Query.Error<Found>>;
    routes: Routes;
    route: Shown;
    label: LocalizedText;
    empty: LocalizedText;
    columns: Readonly<Record<string, Column<Query.InfiniteQuery.Item<Found>>>> &
      Readonly<Record<SortedBy<NoInfer<Shown>>, unknown>>;
    filters?: Filters<NoInfer<Shown>>;
    key?: string;
    onMore: Msg;
  }>,
): View.Content<Msg, Router.PatchSearch>;
export function QueryList<Msg>(
  html: Html.H<Msg>,
  options: Readonly<{
    query: Query.InfiniteQuery.Any;
    result: ListSpec["result"];
    routes: Router.Routes;
    route: Router.Routes["Type"];
    label: LocalizedText;
    empty: LocalizedText;
    columns: Readonly<Record<string, Column<unknown>>>;
    filters?: Parameters<typeof readSearch>[2];
    key?: string;
    onMore: Msg;
  }>,
): View.Content<Msg, Router.PatchSearch> {
  const { query, result, routes, route, label, empty, columns, onMore } = options;
  return ListView(html, {
    key: options.key,
    props: {
      spec: {
        result,
        route,
        label,
        empty,
        keyOf: Option.getOrElse(itemKeyOf(query), () => String),
        columns: Rec.toEntries(columns),
        ...readSearch(routes, route, options.filters ?? {}),
      },
    },
    onEmit: () => onMore,
  });
}
