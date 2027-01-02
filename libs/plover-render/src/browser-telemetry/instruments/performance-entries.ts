import {
  Effect,
  Array as Arr,
  Option,
  Predicate,
  Record as Rec,
  String as Str,
  pipe,
} from "effect";

import type { Attributes } from "#/browser-telemetry/log-record.ts";

/** @hime5 plover.performance-entries.no-attributes */
const NO_ATTRIBUTES: Attributes = {};

/** @internal */
export const fieldsOf = (entry: Readonly<{ toJSON: () => unknown }>): Attributes =>
  Option.getOrElse(
    Option.liftPredicate(entry.toJSON(), (json): json is Attributes => Predicate.isObject(json)),
    () => NO_ATTRIBUTES,
  );

/** @internal */
export const named = (prefix: string, fields: Attributes, names: readonly string[]): Attributes =>
  pipe(
    names,
    Arr.map((name) => [`${prefix}${Str.camelToSnake(name)}`, fields[name]] as const),
    Rec.fromEntries,
  );

/** @internal */
export const observed = (
  type: string,
  signal: AbortSignal,
  each: (entry: PerformanceEntry) => void,
): Effect.Effect<void> =>
  Effect.sync(() => {
    if (!pipe(PerformanceObserver.supportedEntryTypes, Arr.contains(type))) {
      return;
    }
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        each(entry);
      }
    });
    observer.observe({ type, buffered: true });
    signal.addEventListener("abort", () => {
      observer.disconnect();
    });
  });
