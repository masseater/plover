import { Array as Arr, Number as Num, Predicate, Record as Rec, String as Str, pipe } from "effect";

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
  (event: LogEvent): boolean =>
    Num.between({ minimum: filter.from, maximum: filter.to })(event.time) &&
    Str.includes(filter.service)(event.service ?? "") &&
    matchesNeedle(event, filter.needle);
