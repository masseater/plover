import { Array as Arr, Option, Record as Rec } from "effect";

/**
 * @hime5 plover.map-uploads.kept-days
 * @internal
 */
export const KEPT_DAYS = 30;

/** @hime5 plover.map-uploads.day-ms */
const DAY_MS = 86_400_000;

/**
 * @hime5 plover.map-uploads.entry
 * @internal
 */
export interface Entry {
  readonly hash: string;
  readonly seen: number;
}

/**
 * @hime5 plover.map-uploads.entries
 * @internal
 */
export type Entries = Readonly<Record<string, Entry>>;

/**
 * @hime5 plover.map-uploads.uploads
 * @internal
 */
export interface Uploads {
  readonly puts: readonly string[];
  readonly deletes: readonly string[];
  readonly entries: Entries;
}

const changed =
  (entries: Entries) =>
  ([key, hash]: readonly [string, string]): boolean =>
    Option.match(Rec.get(entries, key), {
      onNone: () => true,
      onSome: (entry) => entry.hash !== hash,
    });

const keyOf = ([key]: readonly [string, unknown]): string => key;

/** @internal */
export const uploadsOf = (
  listed: Readonly<Record<string, string>>,
  entries: Entries,
  now: number,
): Uploads => {
  const expired = (entry: Entry): boolean => now - entry.seen > KEPT_DAYS * DAY_MS;
  const unlisted = Rec.filter<string, Entry>((_entry, key) => !Rec.has(listed, key))(entries);
  const seen = Rec.map<string, string, Entry>((hash) => ({ hash, seen: now }))(listed);
  return {
    puts: Arr.map(keyOf)(Arr.filter<[string, string]>(changed(entries))(Rec.toEntries(listed))),
    deletes: Rec.keys(Rec.filter<string, Entry>(expired)(unlisted)),
    entries: { ...Rec.filter<string, Entry>((entry) => !expired(entry))(unlisted), ...seen },
  };
};
