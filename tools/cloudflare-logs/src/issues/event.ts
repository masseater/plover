import { Array as Arr, Option, Predicate, Record as Rec, String as Str, pipe } from "effect";

import type { Filter, Leaf } from "./keys.ts";

/** @hime5 cloudflare-logs.issues.event.separator */
const SEPARATOR = ".";

/** @hime5 cloudflare-logs.issues.event.least-taken */
const LEAST_TAKEN = 1;

/** @hime5 cloudflare-logs.issues.event.flat-event */
export type FlatEvent = Readonly<Record<string, unknown>>;

/** @hime5 cloudflare-logs.issues.event.entry */
type Entry = readonly [string, unknown];

const joined = (prefix: string, key: string): string => {
  if (Str.isEmpty(prefix)) {
    return key;
  }
  return `${prefix}${SEPARATOR}${key}`;
};

const flattenInto = (prefix: string, value: unknown): readonly Entry[] => {
  if (Arr.isArray(value)) {
    return pipe(
      value,
      Arr.flatMap((item: unknown, index) => flattenInto(joined(prefix, String(index)), item)),
    );
  }
  if (Predicate.isObject(value)) {
    return pipe(
      Rec.toEntries({ ...value }),
      Arr.flatMap(([key, item]: Entry) => flattenInto(joined(prefix, key), item)),
    );
  }
  return [[prefix, value]];
};

export const flatten = (value: unknown): FlatEvent => Rec.fromEntries(flattenInto("", value));

const splitAt = (parts: readonly string[], taken: number): readonly [string, string] => [
  Arr.join(Arr.take(parts, taken), SEPARATOR),
  Arr.join(Arr.drop(parts, taken), SEPARATOR),
];

export const valueAt = (value: unknown, path: string): Option.Option<unknown> => {
  if (!Predicate.isObject(value)) {
    return Option.none();
  }
  const record: Readonly<Record<string, unknown>> = { ...value };
  const parts = Str.split(path, SEPARATOR);
  return pipe(
    Rec.get(record, path),
    Option.orElse(() =>
      pipe(
        Arr.range(LEAST_TAKEN, Arr.length(parts) - LEAST_TAKEN),
        Arr.map((taken: number) => splitAt(parts, taken)),
        Arr.findFirst(([head, rest]: readonly [string, string]) =>
          pipe(
            Rec.get(record, head),
            Option.flatMap((inner) => valueAt(inner, rest)),
          ),
        ),
      ),
    ),
  );
};

export const stringAt = (value: unknown, path: string): Option.Option<string> =>
  Option.filter(valueAt(value, path), Predicate.isString);

export const numberAt = (value: unknown, path: string): Option.Option<number> =>
  Option.filter(valueAt(value, path), Predicate.isNumber);

/** @hime5 cloudflare-logs.issues.event.operations */
const OPERATIONS: Readonly<
  Record<Leaf["operation"], (found: Option.Option<unknown>, expected: unknown) => boolean>
> = {
  exists: (found) => Option.exists(found, Predicate.isNotNullish),
  eq: (found, expected) => Option.exists(found, (value) => value === expected),
  neq: (found, expected) => !Option.exists(found, (value) => value === expected),
  gte: (found, expected) =>
    Option.exists(
      found,
      (value) => Predicate.isNumber(value) && Predicate.isNumber(expected) && value >= expected,
    ),
  includes: (found, expected) =>
    Option.exists(
      found,
      (value) =>
        Predicate.isString(value) && Predicate.isString(expected) && Str.includes(expected)(value),
    ),
};

export const matches = (filter: Filter, event: FlatEvent): boolean => {
  if (!("kind" in filter)) {
    return OPERATIONS[filter.operation](Rec.get(event, filter.key), filter.value);
  }
  const each = (inner: Filter): boolean => matches(inner, event);
  if (filter.filterCombination === "and") {
    return pipe(filter.filters, Arr.every(each));
  }
  return pipe(filter.filters, Arr.some(each));
};
