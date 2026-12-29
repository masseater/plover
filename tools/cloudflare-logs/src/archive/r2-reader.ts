import { getBucketObject, listBucketObjects } from "@distilled.cloud/cloudflare/r2";
import { Array as Arr, Effect, Number as Num, Option, Stream, pipe } from "effect";

import { archiveDatePrefixes } from "#/window/index.ts";
import type { TimeRange } from "#/window/index.ts";

import { matchesEventFilter } from "./filter.ts";
import type { EventFilter } from "./filter.ts";
import { decompressArchiveBytes, parseArchiveNdjson } from "./parse.ts";
import type { Archived } from "./parse.ts";

/** @hime5 cloudflare-logs.archive.r2-reader.read-archive-options */
export interface ReadArchiveOptions {
  readonly accountId: string;
  readonly bucketName: string;
  readonly prefixes: readonly string[];
  readonly range: TimeRange;
  readonly filter: EventFilter;
}

/** @hime5 cloudflare-logs.archive.r2-reader.read-object-options */
interface ReadObjectOptions {
  readonly accountId: string;
  readonly bucketName: string;
  readonly objectName: string;
  readonly filter: EventFilter;
}

/** @hime5 cloudflare-logs.archive.r2-reader.fetch-concurrency */
const FETCH_CONCURRENCY = 4;

/** @hime5 cloudflare-logs.archive.r2-reader.list-keys-for-prefix */
const listKeysForPrefix = Effect.fn(function* listKeys(
  accountId: string,
  bucketName: string,
  prefix: string,
) {
  const items = yield* Stream.runCollect(
    listBucketObjects.items({
      accountId,
      bucketName,
      prefix,
    }),
  );
  return pipe(
    items,
    Arr.flatMap((item) => Arr.fromOption(Option.fromNullishOr(item.key))),
  );
});

/** @hime5 cloudflare-logs.archive.r2-reader.read-object-events */
const readObjectEvents = Effect.fn(function* readObject({
  accountId,
  bucketName,
  objectName,
  filter,
}: ReadObjectOptions) {
  const response = yield* getBucketObject({ accountId, bucketName, objectName });
  const bytes = yield* Stream.mkUint8Array(response.body);
  const text = yield* decompressArchiveBytes(bytes);
  const { events, skipped } = parseArchiveNdjson(text);
  return { events: pipe(events, Arr.filter(matchesEventFilter(filter))), skipped };
});

/** @hime5 cloudflare-logs.archive.r2-reader.read-archive-effect */
const readArchiveEffect = Effect.fn(function* readArchive({
  accountId,
  bucketName,
  prefixes,
  range,
  filter,
}: ReadArchiveOptions) {
  const datePrefixes = archiveDatePrefixes(range, prefixes);
  const keyGroups = yield* Effect.forEach(
    datePrefixes,
    (prefix) => listKeysForPrefix(accountId, bucketName, prefix),
    { concurrency: FETCH_CONCURRENCY },
  );
  const keys = pipe(keyGroups, Arr.flatten, Arr.dedupe);
  const objects = yield* Effect.forEach(
    keys,
    (objectName) => readObjectEvents({ accountId, bucketName, objectName, filter }),
    { concurrency: FETCH_CONCURRENCY },
  );
  return {
    events: pipe(
      objects,
      Arr.flatMap(({ events }) => events),
    ),
    skipped: pipe(
      objects,
      Arr.map(({ skipped }) => skipped),
      Num.sumAll,
    ),
  } satisfies Archived;
});

/**
 * @hime5 cloudflare-logs.archive.r2-reader.read-archive-events
 * @internal
 */
export const readArchiveEvents = readArchiveEffect;
