import type { providers } from "@alchemy.run/cloudflare/Providers";
import type { state } from "@alchemy.run/cloudflare/StateStore";
import { Effect, Layer } from "effect";

/** @hime5 cloudflare-site.cloudflare-layers.state-observability */
const STATE_OBSERVABILITY = {
  enabled: true,
  logs: { enabled: true, invocationLogs: false },
};

/** @internal */
export type CloudflareProviders = ReturnType<typeof providers>;

/** @internal */
export const cloudflareProviders: CloudflareProviders = Layer.unwrap(
  Effect.promise(() => import("@alchemy.run/cloudflare/Providers")).pipe(
    Effect.map((module) => module.providers()),
  ),
);

/**
 * @hime5 cloudflare-site.cloudflare-layers.stack-state
 * @internal
 */
export const stackState: ReturnType<typeof state> = Layer.unwrap(
  Effect.promise(() => import("@alchemy.run/cloudflare/StateStore")).pipe(
    Effect.map((module) => module.state({ observability: STATE_OBSERVABILITY })),
  ),
);
