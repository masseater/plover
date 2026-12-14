import type { SecretsStore } from "@alchemy.run/cloudflare";
import { Context } from "effect";
import type { Effect } from "effect";

/** @internal */
export class PloverProbeSecret extends Context.Service<
  PloverProbeSecret,
  Effect.Effect<SecretsStore.Secret>
>()("@masseater.dev/plover/deploy-site/probe-secret/PloverProbeSecret") {
  declare public readonly kind: "Environment";
}
