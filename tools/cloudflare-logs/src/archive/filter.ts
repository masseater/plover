import {
  Array as Arr,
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

/** @hime5 cloudflare-logs.archive.filter.zero */
const ZERO = 0;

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

const eventDedupeKey = (event: LogEvent): string =>
  `${String(event.time)}\0${event.service ?? ""}\0${event.message ?? ""}\0${event.level ?? ""}`;

/** @hime5 cloudflare-logs.archive.filter.log-event-order */
const LOG_EVENT_ORDER: Order.Order<LogEvent> = Order.combineAll([
  Order.flip(Order.mapInput(Order.Number, (event: LogEvent) => event.time)),
  Order.mapInput(Order.String, (event: LogEvent) => event.service ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.level ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.message ?? ""),
  Order.mapInput(Order.String, (event: LogEvent) => event.origin),
]);

export const mergeLogEvents = (
  telemetry: readonly LogEvent[],
  archive: readonly LogEvent[],
  limit: number,
): readonly LogEvent[] => {
  if (limit <= ZERO) {
    return Arr.empty();
  }
  const seen = new Set<string>();
  const unique = pipe(
    [...telemetry, ...archive],
    Arr.filter((event) => {
      const key = eventDedupeKey(event);
      if (seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    }),
  );
  return pipe(unique, Arr.sortBy(LOG_EVENT_ORDER), Arr.take(limit));
};
