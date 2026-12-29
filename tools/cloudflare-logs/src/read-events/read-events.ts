import { queryObservabilityTelemetry } from "@distilled.cloud/cloudflare/workers";
import { Array as Arr, Effect, Option, String as Str, pipe } from "effect";

import type { TimeRange } from "#/window/index.ts";

type Request = Parameters<typeof queryObservabilityTelemetry>[0];

type Filters = NonNullable<NonNullable<Request["parameters"]>["filters"]>;

/** @hime5 cloudflare-logs.read-events.events-request */
export interface EventsRequest {
  readonly accountId: string;
  readonly queryId: string;
  readonly timeframe: TimeRange;
  readonly filters: Filters;
  readonly needle: string;
  readonly limit: number;
  readonly after?: Option.Option<string>;
}

/** @internal */
export const readEvents = Effect.fn(function* readEvents({
  accountId,
  queryId,
  timeframe,
  filters,
  needle,
  limit,
  after = Option.none(),
}: EventsRequest) {
  const { events } = yield* queryObservabilityTelemetry({
    accountId,
    queryId,
    view: "events",
    limit,
    timeframe,
    ...Option.match(after, { onNone: () => ({}), onSome: (id) => ({ offset: id }) }),
    parameters: {
      filters,
      ...pipe(
        Option.liftPredicate(needle, Str.isNonEmpty),
        Option.match({ onNone: () => ({}), onSome: (value) => ({ needle: { value } }) }),
      ),
    },
  });
  return pipe(
    Option.fromNullishOr(events),
    Option.flatMapNullishOr((page) => page.events),
    Option.getOrElse(() => Arr.empty()),
  );
});
