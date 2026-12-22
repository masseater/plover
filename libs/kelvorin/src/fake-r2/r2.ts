import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, pipe } from "effect";
import { Miniflare } from "miniflare";

import { heldByWorker, reopenable } from "#/miniflare.ts";

export type Bucket = Awaited<ReturnType<Miniflare["getR2Bucket"]>>;

/** @hime5 kelvorin.r2.handle */
export type R2 = Readonly<{
  bucket: Effect.Effect<Bucket>;
  objectCount: Effect.Effect<number>;
  resetBucket: Effect.Effect<void>;
}>;

/** @hime5 kelvorin.r2.binding */
const BINDING = "BUCKET";

/** @hime5 kelvorin.r2.empty-worker */
const EMPTY_WORKER = "export default { fetch: () => new Response(null) };";

/** @hime5 kelvorin.r2.worker-name */
const WORKER_NAME = "r2";

/** @hime5 kelvorin.r2.main-module */
const MAIN_MODULE = "worker.mjs";

/** @hime5 kelvorin.r2.compatibility-date */
const COMPATIBILITY_DATE = "2026-12-01";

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
        workers: [
          {
            config: {
              name: WORKER_NAME,
              compatibilityDate: COMPATIBILITY_DATE,
              manifest: {
                mainModule: MAIN_MODULE,
                modules: { [MAIN_MODULE]: { type: "esm", contents: EMPTY_WORKER } },
              },
              env: { [BINDING]: { type: "r2", name: BINDING } },
            },
          },
        ],
        unsafeRuntimeEnv: tailRuntimeEnv(),
      }),
    prepare: (miniflare) => Effect.promise(() => miniflare.getR2Bucket(BINDING)),
  });
  heldByWorker(opened);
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
