import { CloudflareEnvironment } from "@alchemy.run/cloudflare/CloudflareEnvironment";
import { Secret as StoreSecret } from "@alchemy.run/cloudflare/SecretsStore";
import { PloverProbeSecret, clientSourceMapsProvider } from "@r_masseater/plover/stack";
import { Effect, Layer } from "effect";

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
    stage: "prod",
  }),
);

/**
 * @hime5 cloudflare-site.plover-providers.plover-providers
 * @internal
 */
export const ploverProviders = Layer.mergeAll(clientSourceMapsProvider, probeSecret);
