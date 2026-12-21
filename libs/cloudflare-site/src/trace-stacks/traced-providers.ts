import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Secret as StoreSecret } from "@alchemy.run/cloudflare/SecretsStore";
import { deleteBucketObject, uploadBucketObject } from "@distilled.cloud/cloudflare/r2";
import { PloverProbeSecret, clientSourceMapsProvider } from "@r_masseater/plover/stack";
import { withWorkersTracing } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import type { TracingOptions } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import { succeed as succeedProvider } from "alchemy/Provider";
import { Effect, Layer, Redacted } from "effect";

import { BucketObject } from "#/api/index.ts";
import { demotedRateOf } from "#/read-demotions/index.ts";

/** @hime5 cloudflare-site.traced-providers.account-id-of */
const accountIdOf = Effect.flatten(CloudflareEnvironment).pipe(
  Effect.map(({ accountId }) => accountId),
);

/** @hime5 cloudflare-site.traced-providers.bucket-object-provider */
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

/** @hime5 cloudflare-site.traced-providers.probe-secret */
const probeSecret = Layer.succeed(
  PloverProbeSecret,
  StoreSecret.ref("HubPLOVER_PROBE_SECRET", {
    stack: "masseater-dev-credential-broker",
    stage: "prod",
  }),
);

/** @hime5 cloudflare-site.traced-providers.plover-providers */
const ploverProviders = Layer.mergeAll(bucketObjectProvider, clientSourceMapsProvider, probeSecret);

export type Sampling = Pick<TracingOptions, "traceSampleRate" | "logSampleRate">;

type ReadRate = ReturnType<typeof demotedRateOf>;

const demotedRate = (
  scriptName: string,
): Effect.Effect<
  Effect.Success<ReadRate>,
  Effect.Error<ReadRate>,
  Effect.Services<ReadRate> | CloudflareEnvironment
> => accountIdOf.pipe(Effect.flatMap((accountId) => demotedRateOf(accountId, scriptName)));

/** @hime5 cloudflare-site.traced-providers.state-observability */
const STATE_OBSERVABILITY = {
  enabled: true,
  logs: { enabled: true, invocationLogs: false },
};

/** @hime5 cloudflare-site.traced-providers.cloudflare-providers */
const cloudflareProviders = Layer.unwrap(
  Effect.promise(() => import("@alchemy.run/cloudflare/Providers")).pipe(
    Effect.map(({ providers }) => providers()),
  ),
);

/** @hime5 cloudflare-site.traced-providers.stack-state */
const stackState = Layer.unwrap(
  Effect.promise(() => import("@alchemy.run/cloudflare/StateStore")).pipe(
    Effect.map(({ state }) => state({ observability: STATE_OBSERVABILITY })),
  ),
);

/**
 * @hime5 cloudflare-site.traced-providers.traced-stack-props
 * @internal
 */
export const tracedStackProps = {
  providers: cloudflareProviders.pipe(withWorkersTracing({ demotedRate }), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
};

/** @internal */
export const sampledStackProps = (sampling: Sampling): typeof tracedStackProps => ({
  providers: cloudflareProviders.pipe(withWorkersTracing({ ...sampling, demotedRate }), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
});

/** @internal */
export const bootstrapSampledStackProps = (sampling: Sampling): typeof tracedStackProps => ({
  providers: cloudflareProviders.pipe(withWorkersTracing(sampling), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
});

/**
 * @hime5 cloudflare-site.traced-providers.bootstrap-traced-stack-props
 * @internal
 */
export const bootstrapTracedStackProps: typeof tracedStackProps = bootstrapSampledStackProps({});
