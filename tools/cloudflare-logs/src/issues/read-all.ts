import { queryObservabilityTelemetry } from "@distilled.cloud/cloudflare/workers";
import { Array as Arr, Effect, Option, Record as Rec, String as Str, pipe } from "effect";

import type { TimeRange } from "#/window/index.ts";

import { flatten } from "./event.ts";
import type { Filter, Group, Leaf } from "./keys.ts";
import type { ReadEvent } from "./occurrences.ts";

/** @hime5 cloudflare-logs.issues.read-all.page */
const PAGE = 1000;

/** @hime5 cloudflare-logs.issues.read-all.most-events */
const MOST_EVENTS = 200_000;

/** @hime5 cloudflare-logs.issues.read-all.read-options */
export interface ReadOptions {
  readonly accountId: string;
  readonly queryId: string;
  readonly timeframe: TimeRange;
  readonly filters: readonly Filter[];
  readonly needle: string;
}

/** @hime5 cloudflare-logs.issues.read-all.read-all */
export interface ReadAll {
  readonly events: readonly ReadEvent[];
  readonly complete: boolean;
}

const prefixed = (prefix: string, value: unknown): Readonly<Record<string, unknown>> =>
  Rec.mapKeys(flatten(value), (key) => `${prefix}.${key}`);

/** @hime5 cloudflare-logs.issues.read-all.raw-event */
export interface RawEvent {
  readonly timestamp: number;
  readonly metadata: { readonly id: string };
  readonly workers?: unknown;
  readonly source: unknown;
}

/** @internal */
export const readEventOf = (event: RawEvent): ReadEvent => ({
  id: event.metadata.id,
  time: event.timestamp,
  source: event.source,
  flat: {
    ...flatten(event.source),
    ...prefixed("$metadata", event.metadata),
    ...prefixed("$workers", event.workers),
  },
});

/** @hime5 cloudflare-logs.issues.read-all.query-filter */
type QueryFilter =
  | Leaf
  | {
      readonly kind: "group";
      readonly filterCombination: Group["filterCombination"];
      filters: QueryFilter[];
    };

const queryFilterOf = (filter: Filter): QueryFilter => {
  if (!("kind" in filter)) {
    return filter;
  }
  return { ...filter, filters: [...pipe(filter.filters, Arr.map(queryFilterOf))] };
};

/** @internal */
export const needleOf = (needle: string): { readonly needle?: { readonly value: string } } =>
  pipe(
    Option.liftPredicate(needle, Str.isNonEmpty),
    Option.match({ onNone: () => ({}), onSome: (value) => ({ needle: { value } }) }),
  );

const pageOf = Effect.fn("cloudflare-logs.issues.read-page")(function* readPage(
  options: ReadOptions,
  offset: Option.Option<string>,
) {
  const result = yield* queryObservabilityTelemetry({
    accountId: options.accountId,
    queryId: options.queryId,
    view: "events",
    limit: PAGE,
    timeframe: options.timeframe,
    ...Option.match(offset, { onNone: () => ({}), onSome: (id) => ({ offset: id }) }),
    parameters: {
      filters: [...pipe(options.filters, Arr.map(queryFilterOf))],
      ...needleOf(options.needle),
    },
  });
  return pipe(
    Option.fromNullishOr(result.events),
    Option.flatMap(({ events }) => Option.fromNullishOr(events)),
    Option.getOrElse(() => Arr.empty()),
    Arr.map(readEventOf),
  );
});

const readFrom = (
  options: ReadOptions,
  read: readonly ReadEvent[],
  offset: Option.Option<string>,
): Effect.Effect<
  ReadAll,
  Effect.Error<ReturnType<typeof pageOf>>,
  Effect.Services<ReturnType<typeof pageOf>>
> =>
  Effect.flatMap(pageOf(options, offset), (page) => {
    const events = Arr.appendAll(read, page);
    if (Arr.length(page) < PAGE) {
      return Effect.succeed({ events, complete: true });
    }
    if (Arr.length(events) >= MOST_EVENTS) {
      return Effect.succeed({ events, complete: false });
    }
    return readFrom(
      options,
      events,
      Option.map(Arr.last(page), ({ id }) => id),
    );
  });

/** @internal */
export const readAll = (options: ReadOptions): ReturnType<typeof readFrom> =>
  readFrom(options, [], Option.none());
