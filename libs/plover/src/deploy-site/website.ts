import { Website } from "@alchemy.run/cloudflare";
import type { Providers, Workers } from "@alchemy.run/cloudflare";
import type { InputProps } from "alchemy/Input";
import type { Effect } from "effect";

import { compatibility } from "#/compatibility.ts";

/** @stability experimental */
export type WebsiteProps<Bindings extends Workers.WorkerBindingProps> = InputProps<
  Omit<
    Website.ViteProps<Bindings>,
    "compatibility" | "logpush" | "observability" | "assets" | "limits"
  >
> &
  Readonly<{
    assets?: Omit<Workers.AssetsConfig, "notFoundHandling">;
    limits: NonNullable<Website.ViteProps["limits"]> & Readonly<{ cpuMs: number }>;
  }>;

/** @stability experimental */
export type Deployed<Bindings extends Workers.WorkerBindingProps> = Effect.Effect<
  Workers.Worker<{
    [
      Name in keyof Workers.NormalizedBindings<Bindings, Workers.WorkerAssetsConfig>
    ]: Workers.NormalizedBindings<Bindings, Workers.WorkerAssetsConfig>[Name];
  }>,
  never,
  Providers
>;

/** @hime5 plover.website.traced */
const TRACED = {
  enabled: true,
  logs: { enabled: true, invocationLogs: true },
  traces: { enabled: true },
} as const;

/** @stability experimental */
export const website = <const Bindings extends Workers.WorkerBindingProps>(
  id: string,
  { assets, limits, ...props }: WebsiteProps<Bindings>,
): Deployed<Bindings> =>
  Website.Vite<Bindings>(id, {
    ...props,
    compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
    limits: { ...limits, cpuMs: limits.cpuMs },
    logpush: true,
    observability: TRACED,
    assets: { ...assets, notFoundHandling: "404-page" },
  });
