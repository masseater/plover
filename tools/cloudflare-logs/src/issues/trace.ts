import { getBucketObject } from "@distilled.cloud/cloudflare/r2";
import {
  clientMapKey,
  framesOf,
  originalFrame,
  traceMapOf,
  workerMapModule,
} from "@masseater.dev/plover/sourcemaps";
import type { Frame, Unresolved } from "@masseater.dev/plover/sourcemaps";
import { Array as Arr, Effect, Option, Record as Rec, Result, Stream, pipe } from "effect";

import type { Occurrence } from "./occurrences.ts";
import { readVersion } from "./versions.ts";
import type { VersionKey, VersionSource } from "./versions.ts";

/** @hime5 cloudflare-logs.issues.trace.concurrency */
const CONCURRENCY = 4;

/** @hime5 cloudflare-logs.issues.trace.separator */
const SEPARATOR = "\n";

/** @hime5 cloudflare-logs.issues.trace.traced */
export interface Traced {
  readonly generated: Frame;
  readonly original: Result.Result<Frame, Unresolved>;
  readonly mapId: Option.Option<string>;
}

/** @hime5 cloudflare-logs.issues.trace.sources */
export interface Sources {
  readonly versions: Readonly<Record<string, VersionSource>>;
  readonly maps: Readonly<Record<string, string>>;
}

const versionIdOf = (key: VersionKey): string => `${key.scriptName}${SEPARATOR}${key.versionId}`;

const versionKeyOf = (occurrence: Occurrence): Option.Option<VersionKey> =>
  occurrence.versionId.pipe(
    Option.map((versionId) => ({ scriptName: occurrence.scriptName, versionId })),
  );

/** @hime5 cloudflare-logs.issues.trace.client-ref */
interface ClientRef {
  readonly id: string;
  readonly bucketName: string;
  readonly objectName: string;
}

const clientRefOf = (bucketName: string, objectName: string): ClientRef => ({
  id: `client${SEPARATOR}${bucketName}${SEPARATOR}${objectName}`,
  bucketName,
  objectName,
});

const workerMapId = (
  source: VersionSource,
  versionId: string,
  frame: Frame,
): Result.Result<string, Unresolved> => {
  if (source.status !== "found") {
    return Result.fail(source.status);
  }
  return pipe(
    workerMapModule(frame.file, source.modules),
    Option.map((module) => `worker${SEPARATOR}${versionId}${SEPARATOR}${module}`),
    Result.fromOption((): Unresolved => "no-map"),
  );
};

const clientRef = (source: VersionSource, frame: Frame): Result.Result<ClientRef, Unresolved> =>
  pipe(
    source.client,
    Result.fromOption((): Unresolved => {
      if (source.status === "forbidden") {
        return "forbidden";
      }
      return "no-map";
    }),
    Result.flatMap((place) =>
      pipe(
        clientMapKey(place.base, frame.file),
        Option.map((key) => clientRefOf(place.bucketName, key)),
        Result.fromOption((): Unresolved => "no-map"),
      ),
    ),
  );

const sourceOf = (
  versions: Sources["versions"],
  occurrence: Occurrence,
): Option.Option<{ readonly versionId: string; readonly source: VersionSource }> =>
  pipe(
    versionKeyOf(occurrence),
    Option.map(versionIdOf),
    Option.flatMap((versionId) =>
      pipe(
        Rec.get(versions, versionId),
        Option.map((source) => ({ versionId, source })),
      ),
    ),
  );

const mapIdOf = (
  versions: Sources["versions"],
  occurrence: Occurrence,
  frame: Frame,
): Result.Result<string, Unresolved> =>
  pipe(
    sourceOf(versions, occurrence),
    Result.fromOption((): Unresolved => "no-map"),
    Result.flatMap(({ versionId, source }) => {
      if (occurrence.side === "worker") {
        return workerMapId(source, versionId, frame);
      }
      return Result.map(clientRef(source, frame), ({ id }) => id);
    }),
  );

const clientRefsOf = (
  versions: Sources["versions"],
  occurrence: Occurrence,
): readonly ClientRef[] =>
  pipe(
    sourceOf(versions, occurrence),
    Option.match({
      onNone: (): readonly ClientRef[] => [],
      onSome: ({ source }) =>
        pipe(
          framesOf(occurrence),
          Arr.flatMap((frame: Frame) =>
            clientRef(source, frame).pipe(Result.getSuccess, Arr.fromOption),
          ),
        ),
    }),
  );

const workerMaps = (versions: Sources["versions"]): Readonly<Record<string, string>> =>
  pipe(
    Rec.toEntries(versions),
    Arr.flatMap(([versionId, source]: readonly [string, VersionSource]) => {
      if (source.status !== "found") {
        return [];
      }
      return pipe(
        Rec.toEntries(source.maps),
        Arr.map(([module, text]: readonly [string, string]): readonly [string, string] => [
          `worker${SEPARATOR}${versionId}${SEPARATOR}${module}`,
          text,
        ]),
      );
    }),
    Rec.fromEntries,
  );

const readClientMap = Effect.fn("cloudflare-logs.issues.read-client-map")(function* readClientMap(
  accountId: string,
  ref: ClientRef,
) {
  const found = yield* getBucketObject({
    accountId,
    bucketName: ref.bucketName,
    objectName: ref.objectName,
  }).pipe(
    Effect.flatMap((response) => Stream.mkUint8Array(response.body)),
    Effect.map((bytes) => Option.some(new TextDecoder().decode(bytes))),
    Effect.catchTag("NoSuchKey", () => Effect.succeed(Option.none<string>())),
  );
  return found.pipe(Option.map((text): readonly [string, string] => [ref.id, text]));
});

/** @internal */
export const readSources = Effect.fn("cloudflare-logs.issues.read-sources")(function* readSources(
  accountId: string,
  occurrences: readonly Occurrence[],
) {
  const keys = pipe(
    occurrences,
    Arr.flatMap((occurrence: Occurrence) => Arr.fromOption(versionKeyOf(occurrence))),
    Arr.dedupeWith((left, right) => versionIdOf(left) === versionIdOf(right)),
  );
  const read = yield* Effect.forEach(
    keys,
    (key) =>
      Effect.map(readVersion(accountId, key), (source) => [versionIdOf(key), source] as const),
    { concurrency: CONCURRENCY },
  );
  const versions = Rec.fromEntries(read);
  const clientRefs = pipe(
    occurrences,
    Arr.filter((occurrence: Occurrence) => occurrence.side === "browser"),
    Arr.flatMap((occurrence: Occurrence) => clientRefsOf(versions, occurrence)),
    Arr.dedupeWith((left, right) => left.id === right.id),
  );
  const clientMaps = yield* Effect.forEach(clientRefs, (ref) => readClientMap(accountId, ref), {
    concurrency: CONCURRENCY,
  });
  return {
    versions,
    maps: { ...workerMaps(versions), ...Rec.fromEntries(Arr.getSomes(clientMaps)) },
  } satisfies Sources;
});

/** @hime5 cloudflare-logs.issues.trace.local-worker */
export interface LocalWorker {
  readonly scriptName: string;
  readonly versionId: string;
  readonly modules: readonly string[];
  readonly maps: Readonly<Record<string, string>>;
  readonly client: Readonly<{
    bucketName: string;
    base: string;
    maps: Readonly<Record<string, string>>;
  }>;
}

/** @internal */
export const localSources = (worker: LocalWorker): Sources => {
  const versions = {
    [versionIdOf(worker)]: {
      status: "found" as const,
      modules: worker.modules,
      maps: worker.maps,
      client: Option.some({ bucketName: worker.client.bucketName, base: worker.client.base }),
    },
  };
  const clientMaps = pipe(
    Rec.toEntries(worker.client.maps),
    Arr.map(([key, text]: readonly [string, string]): readonly [string, string] => [
      clientRefOf(worker.client.bucketName, key).id,
      text,
    ]),
    Rec.fromEntries,
  );
  return { versions, maps: { ...workerMaps(versions), ...clientMaps } };
};

/** @internal */
export const traceOccurrence = (
  sources: Sources,
  maps: Readonly<Record<string, ReturnType<typeof traceMapOf>>>,
  occurrence: Occurrence,
): readonly Traced[] =>
  pipe(
    framesOf(occurrence),
    Arr.map((generated: Frame): Traced => {
      const mapId = mapIdOf(sources.versions, occurrence, generated);
      const original = mapId.pipe(
        Result.flatMap((id) =>
          pipe(
            Rec.get(maps, id),
            Result.fromOption((): Unresolved => "no-map"),
            Result.flatMap((map) =>
              Result.fromOption(originalFrame(map, generated), (): Unresolved => "no-position"),
            ),
          ),
        ),
      );
      return { generated, original, mapId: Result.getSuccess(mapId) };
    }),
  );

/** @internal */
export const traceMapsOf = (
  sources: Sources,
): Readonly<Record<string, ReturnType<typeof traceMapOf>>> =>
  pipe(
    sources.maps,
    Rec.map((text: string) => traceMapOf(text)),
  );
