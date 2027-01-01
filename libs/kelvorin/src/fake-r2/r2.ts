import { R2Bucket } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { open } from "@alchemy.run/cloudflare-runtime/core/platform-proxy/PlatformProxy";
import type { R2Bucket as Bucket, R2Objects } from "@cloudflare/workers-types";
import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, Option, Stream, pipe } from "effect";

import { openBinding } from "#/open-binding.ts";

/** @hime5 kelvorin.r2.handle */
export type R2 = Readonly<{
  bucket: Effect.Effect<Bucket>;
  objectCount: Effect.Effect<number>;
  resetBucket: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.r2.binding */
const BINDING = "BUCKET";

/** @hime5 kelvorin.fake-r2.r2.bucket-bindings */
const bucketBindings = [R2Bucket.local({ binding: BINDING })];

/** @hime5 kelvorin.r2.opened-bucket */
const openedBucket = open<typeof bucketBindings, Readonly<Record<typeof BINDING, Bucket>>>({
  bindings: bucketBindings,
  workerd: { env: tailRuntimeEnv() },
}).pipe(Effect.map(({ env }) => env[BINDING]));

/** @hime5 kelvorin.r2.delete-limit */
const DELETE_LIMIT = 1000;

const pageAfter = (page: R2Objects): Option.Option<Readonly<{ cursor?: string }>> => {
  if (page.truncated) {
    return Option.some({ cursor: page.cursor });
  }
  return Option.none();
};

const namesIn = ({ objects }: R2Objects): readonly string[] =>
  pipe(
    objects,
    Arr.map(({ key }) => key),
  );

const keysOf = (bucket: Bucket): Stream.Stream<string> =>
  Stream.paginate({}, (from: Readonly<{ cursor?: string }>) =>
    Effect.promise(() => bucket.list(from)).pipe(
      Effect.map((page) => [namesIn(page), pageAfter(page)]),
    ),
  );

const emptied = (bucket: Bucket): Effect.Effect<void> =>
  keysOf(bucket).pipe(
    Stream.grouped(DELETE_LIMIT),
    Stream.runForEach((keys) => Effect.promise(() => bucket.delete([...keys]))),
  );

export const makeR2 = (): R2 => {
  const bucket = openBinding(openedBucket);
  return {
    bucket,
    objectCount: bucket.pipe(Effect.map(keysOf), Effect.flatMap(Stream.runCount)),
    resetBucket: bucket.pipe(Effect.flatMap(emptied)),
  };
};
