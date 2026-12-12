import { AnalyticsEngine, Website } from "@alchemy.run/cloudflare";
import type { Providers, Workers } from "@alchemy.run/cloudflare";
import type { InputProps } from "alchemy/Input";
import { Effect, Option } from "effect";

import { compatibility } from "#/compatibility.ts";

/** @hime5 plover.website.request-metrics-dataset */
const REQUEST_METRICS_DATASET = "masseater_dev_plover_request_metrics";

/** @stability experimental */
export type WebsiteProps<Bindings extends Workers.WorkerBindingProps = Workers.WorkerBindingProps> =
  InputProps<
    Omit<
      Website.ViteProps<Bindings>,
      "compatibility" | "logpush" | "observability" | "assets" | "limits"
    >,
    "env"
  > &
    Readonly<{
      assets?: Omit<Workers.AssetsConfig, "notFoundHandling">;
      limits: NonNullable<Website.ViteProps["limits"]> & Readonly<{ cpuMs: number }>;
    }>;

/** @stability experimental */
export type Deployed<
  Bindings extends Workers.WorkerBindingProps = Readonly<{
    REQUEST_METRICS: AnalyticsEngine.Dataset;
  }>,
> = Effect.Effect<
  Workers.Worker<{
    [
      Name in keyof Workers.NormalizedBindings<
        Readonly<{ REQUEST_METRICS: AnalyticsEngine.Dataset }> & Bindings,
        Workers.WorkerAssetsConfig
      >
    ]: Workers.NormalizedBindings<
      Readonly<{ REQUEST_METRICS: AnalyticsEngine.Dataset }> & Bindings,
      Workers.WorkerAssetsConfig
    >[Name];
  }>,
  never,
  Providers
>;

/** @hime5 plover.website.traced */
const TRACED: NonNullable<Workers.WorkerProps["observability"]> = {
  enabled: true,
  logs: { enabled: true, invocationLogs: false },
  traces: { enabled: true },
};

/** @stability experimental */
export function website<const Bindings extends Workers.WorkerBindingProps>(
  id: string,
  props: WebsiteProps<Bindings> & Readonly<{ env: Bindings }>,
): Deployed<Bindings>;
export function website(id: string, props: Omit<WebsiteProps, "env">): Deployed;
export function website(
  id: string,
  { assets, env, limits, ...props }: WebsiteProps,
): Deployed<Workers.WorkerBindingProps> {
  return Effect.gen(function* deployWebsite() {
    const REQUEST_METRICS = yield* AnalyticsEngine.Dataset("RequestMetrics", {
      dataset: REQUEST_METRICS_DATASET,
    });
    const mergedEnv: Readonly<{ REQUEST_METRICS: AnalyticsEngine.Dataset }> &
      Workers.WorkerBindingProps = Option.match(Option.fromUndefinedOr(env), {
      onNone: () => ({ REQUEST_METRICS }),
      onSome: (bindings) => ({ REQUEST_METRICS, ...bindings }),
    });
    return yield* Website.Vite<
      Readonly<{ REQUEST_METRICS: AnalyticsEngine.Dataset }> & Workers.WorkerBindingProps
    >(id, {
      ...props,
      env: mergedEnv,
      compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
      limits: { ...limits, cpuMs: limits.cpuMs },
      logpush: true,
      observability: TRACED,
      assets: { ...assets, notFoundHandling: "404-page" },
    });
  });
}
