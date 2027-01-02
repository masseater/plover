import { Array as Arr, MutableHashSet, Order, pipe } from "effect";

import type { LogEvent } from "./parse.ts";

const LOG_EVENT_ORDER: Order.Order<LogEvent> = Order.combineAll([
  Order.flip(Order.mapInput(Order.Number, (event: LogEvent) => event.time)),
  Order.mapInput(Order.String, (event: LogEvent) => event.service ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.level ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.message ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.origin),
]);

/** @hime5 cloudflare-logs.archive.filter.merged */
export interface Merged {
  readonly events: readonly LogEvent[];
  readonly isCut: boolean;
}

const withoutCopies = (events: readonly LogEvent[]): readonly LogEvent[] => {
  const seen = MutableHashSet.empty<LogEvent>();
  return pipe(
    events,
    Arr.filter((event) => {
      const isNew = !MutableHashSet.has(seen, event);
      MutableHashSet.add(seen, event);
      return isNew;
    }),
  );
};

export const mergeLogEvents = (
  telemetry: readonly LogEvent[],
  archive: readonly LogEvent[],
  limit: number,
): Merged => {
  const events = pipe([...telemetry, ...withoutCopies(archive)], Arr.sortBy(LOG_EVENT_ORDER));
  return { events: Arr.take(events, limit), isCut: events.length >= limit };
};
