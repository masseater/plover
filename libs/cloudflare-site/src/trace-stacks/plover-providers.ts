import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Secret as StoreSecret } from "@alchemy.run/cloudflare/SecretsStore";
import { PloverProbeSecret, clientSourceMapsProvider } from "@r_masseater/plover/stack";
import { Effect, Layer } from "effect";

import { prodStage } from "#/reference-owner-stack/index.ts";

/**
 * @hime5 cloudflare-site.plover-providers.account-id-of
 * @internal
 */
export const accountIdOf = Effect.flatten(CloudflareEnvironment).pipe(
  Effect.map(({ accountId }) => accountId),
);

/** @hime5 cloudflare-site.plover-providers.probe-secret */
const probeSecret = Layer.succeed(
  PloverProbeSecret,
  StoreSecret.ref("HubPLOVER_PROBE_SECRET", {
    stack: "masseater-dev-credential-broker",
    stage: prodStage(),
  }),
);

type PloverProviders = Layer.Layer<
  Layer.Success<typeof clientSourceMapsProvider> | Layer.Success<typeof probeSecret>,
  Layer.Error<typeof clientSourceMapsProvider>,
  Layer.Services<typeof clientSourceMapsProvider>
>;

/**
 * @hime5 cloudflare-site.plover-providers.plover-providers
 * @internal
 */
export const ploverProviders: PloverProviders = Layer.mergeAll(
  clientSourceMapsProvider,
  probeSecret,
);
