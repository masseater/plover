import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Secret as StoreSecret } from "@alchemy.run/cloudflare/SecretsStore";
import { deleteBucketObject, uploadBucketObject } from "@distilled.cloud/cloudflare/r2";
import { PloverProbeSecret, clientSourceMapsProvider } from "@r_masseater/plover/stack";
import { succeed as succeedProvider } from "alchemy/Provider";
import { Effect, Layer, Redacted } from "effect";

import { BucketObject } from "#/api/index.ts";

/**
 * @hime5 cloudflare-site.plover-providers.account-id-of
 * @internal
 */
export const accountIdOf = Effect.flatten(CloudflareEnvironment).pipe(
  Effect.map(({ accountId }) => accountId),
);

/** @hime5 cloudflare-site.plover-providers.bucket-object-provider */
const bucketObjectProvider = succeedProvider(BucketObject, {
  reconcile: ({ news }) =>
    accountIdOf.pipe(
      Effect.flatMap((accountId) =>
        uploadBucketObject({
          accountId,
          bucketName: news.bucketName,
          objectName: news.key,
          body: Redacted.value(news.value),
          contentType: "text/plain",
        }).pipe(Effect.as({ accountId, bucketName: news.bucketName, key: news.key })),
      ),
    ),
  delete: ({ output }) =>
    deleteBucketObject({
      accountId: output.accountId,
      bucketName: output.bucketName,
      objectName: output.key,
    }).pipe(
      Effect.asVoid,
      Effect.catchTags({ NoSuchBucket: () => Effect.void, NoSuchKey: () => Effect.void }),
    ),
});

/** @hime5 cloudflare-site.plover-providers.probe-secret */
const probeSecret = Layer.succeed(
  PloverProbeSecret,
  StoreSecret.ref("HubPLOVER_PROBE_SECRET", {
    stack: "masseater-dev-credential-broker",
    stage: "prod",
  }),
);

/**
 * @hime5 cloudflare-site.plover-providers.plover-providers
 * @internal
 */
export const ploverProviders = Layer.mergeAll(
  bucketObjectProvider,
  clientSourceMapsProvider,
  probeSecret,
);
