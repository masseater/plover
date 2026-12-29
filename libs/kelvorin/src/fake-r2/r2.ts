import { Array as Arr, Effect, Option, Stream, pipe } from "effect";
import type { Miniflare } from "miniflare";

import { openBinding } from "#/open-binding.ts";

export type Bucket = Awaited<ReturnType<Miniflare["getR2Bucket"]>>;

/** @hime5 kelvorin.r2.handle */
export type R2 = Readonly<{
  bucket: Effect.Effect<Bucket>;
  objectCount: Effect.Effect<number>;
  resetBucket: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.r2.binding */
const BINDING = "BUCKET";

/** @hime5 kelvorin.r2.worker-name */
const WORKER_NAME = "r2";

/** @hime5 kelvorin.r2.delete-limit */
const DELETE_LIMIT = 1000;

type Page = Awaited<ReturnType<Bucket["list"]>>;

const pageAfter = (page: Page): Option.Option<Readonly<{ cursor?: string }>> => {
  if (page.truncated) {
    return Option.some({ cursor: page.cursor });
  }
  return Option.none();
};

const namesIn = ({ objects }: Page): readonly string[] =>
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
  const bucket = openBinding({
    name: WORKER_NAME,
    env: { [BINDING]: { type: "r2", name: BINDING } },
    ready: (miniflare) => Effect.promise(() => miniflare.getR2Bucket(BINDING)),
  });
  return {
    bucket,
    objectCount: bucket.pipe(Effect.map(keysOf), Effect.flatMap(Stream.runCount)),
    resetBucket: bucket.pipe(Effect.flatMap(emptied)),
  };
};
