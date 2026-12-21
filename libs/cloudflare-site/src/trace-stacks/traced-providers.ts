import type { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { withWorkersTracing } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import type { TracingOptions } from "@r_masseater/workers-otel/workers-tracing/alchemy";
import type { StackProps } from "alchemy/Stack";
import { Effect, Layer } from "effect";

import { demotedRateOf } from "#/read-demotions/index.ts";

import { cloudflareProviders, stackState } from "./cloudflare-layers.ts";
import type { CloudflareProviders } from "./cloudflare-layers.ts";
import { accountIdOf, ploverProviders } from "./plover-providers.ts";

export type Sampling = Pick<TracingOptions, "traceSampleRate" | "logSampleRate">;

type ReadRate = ReturnType<typeof demotedRateOf>;

const demotedRate = (
  scriptName: string,
): Effect.Effect<
  Effect.Success<ReadRate>,
  Effect.Error<ReadRate>,
  Effect.Services<ReadRate> | CloudflareEnvironment
> => accountIdOf.pipe(Effect.flatMap((accountId) => demotedRateOf(accountId, scriptName)));

/**
 * @hime5 cloudflare-site.traced-providers.traced-stack-props-type
 * @internal
 */
export type TracedStackProps = StackProps<
  Layer.Success<CloudflareProviders> | Layer.Success<typeof ploverProviders>
>;

/**
 * @hime5 cloudflare-site.traced-providers.traced-stack-props
 * @internal
 */
export const tracedStackProps: TracedStackProps = {
  providers: cloudflareProviders.pipe(withWorkersTracing({ demotedRate }), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
};

/** @internal */
export const sampledStackProps = (sampling: Sampling): TracedStackProps => ({
  providers: cloudflareProviders.pipe(withWorkersTracing({ ...sampling, demotedRate }), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
});

/** @internal */
export const bootstrapSampledStackProps = (sampling: Sampling): TracedStackProps => ({
  providers: cloudflareProviders.pipe(withWorkersTracing(sampling), (traced) =>
    ploverProviders.pipe(Layer.provideMerge(traced)),
  ),
  state: stackState,
});

/**
 * @hime5 cloudflare-site.traced-providers.bootstrap-traced-stack-props
 * @internal
 */
export const bootstrapTracedStackProps: TracedStackProps = bootstrapSampledStackProps({});
