import cloudflare from "@alchemy.run/cloudflare-runtime/vite";
import type { CloudflareVitePluginOptions } from "@alchemy.run/cloudflare-runtime/vite";
import type { PluginOption } from "vite-plus";

import { toolingCompatibility } from "#/compatibility/index.ts";

import { rootNamed } from "./worker-name.ts";

/**
 * @hime5 plover.vite-plugins.cloudflare-options
 * @internal
 */
export interface CloudflareOptions {
  readonly cloudflare?: CloudflareVitePluginOptions;
}

/** @hime5 plover.vite-plugins.worker-paths */
const WORKER_PATHS = ["/*", "!/@*", "!/src/*", "!/node_modules/*", "!/*.*"];

/** @internal */
export const workerPlugins = (options: CloudflareOptions, alchemy: boolean): PluginOption[] => {
  if (alchemy) {
    return [];
  }
  const named = rootNamed({ bindings: [], assets: { runWorkerFirst: WORKER_PATHS } });
  return [
    named.plugin,
    cloudflare({
      compatibilityDate: toolingCompatibility.date,
      compatibilityFlags: [...toolingCompatibility.flags],
      worker: named.worker,
      ...options.cloudflare,
    }),
  ];
};
