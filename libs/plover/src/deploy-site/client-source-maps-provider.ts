import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import type { SourceServices } from "@alchemy.run/cloudflare/Workers/Source";
import { deleteBucketObject, uploadBucketObject } from "@distilled.cloud/cloudflare/r2";
import type { CloudflareOpContext, UploadBucketObjectError } from "@distilled.cloud/cloudflare/r2";
import { succeed as succeedProvider } from "alchemy/Provider";
import type { Stack } from "alchemy/Stack";
import { Clock, Effect, FileSystem, Option, Record as Rec } from "effect";
import type { PlatformError } from "effect";

import type {
  ClientSourceMapsProps,
  ClientSourceMapsResource,
  SourceMapsFailure,
} from "./client-source-maps.ts";
import { ClientSourceMaps } from "./client-source-maps.ts";
import type { Files, Found } from "./found-maps.ts";
import { foundIn, rebuiltFound } from "./found-maps.ts";
import type { Entries } from "./map-uploads.ts";
import { uploadsOf } from "./map-uploads.ts";

/** @hime5 plover.client-source-maps-provider.concurrency */
const CONCURRENCY = 8;

/** @hime5 plover.client-source-maps-provider.content-type */
const CONTENT_TYPE = "application/json";

type Attributes = ClientSourceMapsResource["Attributes"];

/** @hime5 plover.client-source-maps-provider.upload-services */
type UploadServices = CloudflareEnvironment | CloudflareOpContext;

const accountIdOf: Effect.Effect<string, never, CloudflareEnvironment> = Effect.flatten(
  CloudflareEnvironment,
).pipe(Effect.map(({ accountId }) => accountId));

/** @hime5 plover.client-source-maps-provider.target */
interface Target {
  readonly accountId: string;
  readonly bucketName: string;
  readonly files: Readonly<Record<string, string>>;
}

const put =
  (target: Target) =>
  (
    key: string,
  ): Effect.Effect<
    void,
    PlatformError.PlatformError | UploadBucketObjectError,
    FileSystem.FileSystem | CloudflareOpContext
  > =>
    Effect.fromOption(Rec.get(target.files, key)).pipe(
      Effect.orDie,
      Effect.flatMap((file) => FileSystem.FileSystem.use((fs) => fs.readFileString(file))),
      Effect.flatMap((body) =>
        uploadBucketObject({
          accountId: target.accountId,
          bucketName: target.bucketName,
          objectName: key,
          body,
          contentType: CONTENT_TYPE,
        }),
      ),
      Effect.asVoid,
    );

const removed =
  (target: Target) =>
  (key: string): Effect.Effect<void, never, CloudflareOpContext> =>
    deleteBucketObject({
      accountId: target.accountId,
      bucketName: target.bucketName,
      objectName: key,
    }).pipe(Effect.asVoid, Effect.orDie);

const entriesOf = (input: ClientSourceMapsProps, previous: Option.Option<Attributes>): Entries =>
  previous.pipe(
    Option.filter(({ bucketName }) => bucketName === input.bucketName),
    Option.map(({ entries }) => entries),
    Option.getOrElse((): Entries => ({})),
  );

const uploaded = (
  input: ClientSourceMapsProps,
  previous: Option.Option<Attributes>,
  found: Found,
): Effect.Effect<
  Attributes,
  PlatformError.PlatformError | UploadBucketObjectError,
  FileSystem.FileSystem | UploadServices
> =>
  Effect.gen(function* upload() {
    const accountId = yield* accountIdOf;
    const now = yield* Clock.currentTimeMillis;
    const plan = uploadsOf(found.listed, entriesOf(input, previous), now);
    const target = { accountId, bucketName: input.bucketName, files: found.files };
    const options = { concurrency: CONCURRENCY, discard: true } as const;
    yield* Effect.forEach(plan.puts, put(target), options);
    yield* Effect.forEach(plan.deletes, removed(target), options);
    return {
      bucketName: input.bucketName,
      versionId: input.worker.versionId,
      entries: plan.entries,
    };
  });

const reconciled = (
  input: ClientSourceMapsProps,
  fqn: string,
  previous: Option.Option<Attributes>,
): Effect.Effect<
  Attributes,
  SourceMapsFailure | PlatformError.PlatformError | UploadBucketObjectError,
  Files | UploadServices | SourceServices | Stack
> =>
  Effect.gen(function* reconcile() {
    const found = yield* foundIn(input);
    if (!Rec.isEmptyRecord(found.listed)) {
      return yield* uploaded(input, previous, found);
    }
    const done = previous.pipe(
      Option.filter(({ versionId }) => versionId === input.worker.versionId),
    );
    if (Option.isSome(done)) {
      return done.value;
    }
    const rebuiltMaps = yield* rebuiltFound(input, fqn);
    return yield* uploaded(input, previous, rebuiltMaps);
  });

/**
 * @stability experimental
 * @hime5 plover.client-source-maps-provider.client-source-maps-provider
 */
export const clientSourceMapsProvider = succeedProvider(ClientSourceMaps, {
  reconcile: ({ fqn, news, output }) => reconciled(news, fqn, Option.fromUndefinedOr(output)),
  delete: () => Effect.void,
});
