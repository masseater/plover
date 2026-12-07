import { tailRuntimeEnv } from "@r_masseater/masseater-utils/vitest-otlp/workers";
import { Array as Arr, Effect, pipe } from "effect";
import { Miniflare } from "miniflare";

import { heldBySuite, reopenable } from "#/shared/lib/miniflare.ts";

export type Bucket = Awaited<ReturnType<Miniflare["getR2Bucket"]>>;

export type R2 = Readonly<{
  bucket: Effect.Effect<Bucket>;
  objectCount: Effect.Effect<number>;
  resetBucket: Effect.Effect<void>;
}>;

const BINDING = "BUCKET";
const EMPTY_WORKER = "export default { fetch: () => new Response(null) };";

const keysIn = (bucket: Bucket): Effect.Effect<readonly string[]> =>
  Effect.promise(() => bucket.list()).pipe(
    Effect.map(({ objects }) =>
      pipe(
        objects,
        Arr.map((object) => object.key),
      ),
    ),
  );

const emptied = (bucket: Bucket): Effect.Effect<void> =>
  keysIn(bucket).pipe(
    Effect.flatMap((keys) =>
      Effect.when(
        Effect.promise(() => bucket.delete([...keys])),
        Effect.succeed(Arr.isReadonlyArrayNonEmpty(keys)),
      ),
    ),
    Effect.asVoid,
  );

export const makeR2 = (): R2 => {
  const opened = reopenable({
    make: () =>
      new Miniflare({
        modules: true,
        script: EMPTY_WORKER,
        r2Buckets: [BINDING],
        unsafeRuntimeEnv: tailRuntimeEnv,
      }),
    prepare: (miniflare) => Effect.promise(() => miniflare.getR2Bucket(BINDING)),
  });
  heldBySuite(opened);
  const bucket = opened.current;
  return {
    bucket,
    objectCount: bucket.pipe(
      Effect.flatMap(keysIn),
      Effect.map((keys) => keys.length),
    ),
    resetBucket: bucket.pipe(Effect.flatMap(emptied)),
  };
};
