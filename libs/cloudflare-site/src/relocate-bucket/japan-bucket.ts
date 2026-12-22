import type { BucketLifecycleRule as R2BucketLifecycleRule } from "@alchemy.run/cloudflare/R2";
import { Bucket as R2Bucket } from "@alchemy.run/cloudflare/R2";
import { RemovalPolicy } from "alchemy";
import { Effect, Option } from "effect";

import { japanBucketHint } from "#/config/index.ts";

/** @hime5 cloudflare-site.japan-bucket.props */
export interface JapanBucketProps {
  readonly name: string;
  readonly lifecycleRules: Option.Option<readonly R2BucketLifecycleRule[]>;
}

const rulesOf = (
  rules: Option.Option<readonly R2BucketLifecycleRule[]>,
): { readonly lifecycleRules?: R2BucketLifecycleRule[] } =>
  Option.match(rules, {
    onNone: () => ({}),
    onSome: (some) => ({ lifecycleRules: [...some] }),
  });

export const japanBucketName = (name: string): string => `${name}-japan`;

export const japanBucket = Effect.fn(function* japanBucket(
  id: string,
  { name, lifecycleRules }: JapanBucketProps,
) {
  return yield* R2Bucket(`${id}Japan`, {
    name: japanBucketName(name),
    locationHint: japanBucketHint(),
    ...rulesOf(lifecycleRules),
  }).pipe(RemovalPolicy.protect());
});
