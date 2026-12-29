import { Array as Arr, Effect, Option, Record as Rec, pipe } from "effect";

import { readEvents } from "#/read-events/index.ts";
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

const pageOf = Effect.fn(function* pageOf(options: ReadOptions, after: Option.Option<string>) {
  const events = yield* readEvents({
    ...options,
    limit: PAGE,
    filters: [...pipe(options.filters, Arr.map(queryFilterOf))],
    after,
  });
  return pipe(events, Arr.map(readEventOf));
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
