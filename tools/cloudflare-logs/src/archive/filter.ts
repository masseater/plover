import {
  Array as Arr,
  MutableHashSet,
  Number as Num,
  Order,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";

import type { LogEvent } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.filter.event-filter */
export interface EventFilter {
  readonly service: string;
  readonly needle: string;
  readonly from: number;
  readonly to: number;
}

const collectSearchableText = (value: unknown): readonly string[] => {
  if (Predicate.isString(value)) {
    return [value];
  }
  if (Predicate.isNumber(value) || Predicate.isBoolean(value)) {
    return [String(value)];
  }
  if (Arr.isArray(value)) {
    return pipe(value, Arr.flatMap(collectSearchableText));
  }
  if (Predicate.isObject(value)) {
    return pipe(Rec.values(value), Arr.flatMap(collectSearchableText));
  }
  return Arr.empty();
};

const matchesNeedle = (event: LogEvent, needle: string): boolean => {
  if (Str.isEmpty(needle)) {
    return true;
  }
  const loweredNeedle = Str.toLowerCase(needle);
  const haystack = pipe(
    [event.message, event.error, event.workers, event.source],
    Arr.flatMap(collectSearchableText),
    Arr.join("\n"),
    Str.toLowerCase,
  );
  return Str.includes(loweredNeedle)(haystack);
};

export const matchesEventFilter =
  (filter: EventFilter) =>
  (event: LogEvent): boolean => {
    if (!Num.between({ minimum: filter.from, maximum: filter.to })(event.time)) {
      return false;
    }
    if (Str.isNonEmpty(filter.service)) {
      const service = event.service ?? "";
      if (!Str.includes(filter.service)(service)) {
        return false;
      }
    }
    return matchesNeedle(event, filter.needle);
  };

/** @hime5 cloudflare-logs.archive.filter.log-event-order */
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
