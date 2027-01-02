import { Array as Arr, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { makeR2 } from "./r2.ts";

/** @hime5 kelvorin.r2.test.more-than-a-page */
const MORE_THAN_A_PAGE = 1001;

/** @hime5 kelvorin.r2.test.long-ms */
const LONG_MS = 60_000;

/** @hime5 kelvorin.r2.test.no-amount */
const NO_AMOUNT = 0;

/** @hime5 kelvorin.r2.test.r2 */
const r2 = makeR2();

test(
  "every object is counted and removed when the bucket lists them in several pages",
  () =>
    Effect.gen(function* pages() {
      const bucket = yield* r2.bucket;
      yield* Effect.forEach(
        Arr.makeBy(MORE_THAN_A_PAGE, String),
        (key) => Effect.promise(() => bucket.put(key, key)),
        { concurrency: 50, discard: true },
      );
      const put = yield* r2.objectCount;
      yield* r2.resetBucket;
      const left = yield* r2.objectCount;

      expect([put, left]).toStrictEqual([MORE_THAN_A_PAGE, NO_AMOUNT]);
    }).pipe(Effect.runPromise),
  LONG_MS,
);
