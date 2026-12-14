import { AnalyticsEngine, R2, Website } from "@alchemy.run/cloudflare";
import type { Providers, SecretsStore, Workers } from "@alchemy.run/cloudflare";
import { RemovalPolicy } from "alchemy";
import type { InputProps } from "alchemy/Input";
import { map } from "alchemy/Output";
import type { Output } from "alchemy/Output";
import type { Provider } from "alchemy/Provider";
import { Effect, Option } from "effect";

import { compatibility } from "#/compatibility.ts";

import type { ClientSourceMapsResource } from "./client-source-maps.ts";
import { ClientSourceMaps } from "./client-source-maps.ts";
import { PloverProbeSecret } from "./probe-secret.ts";

/** @hime5 plover.website.root-base */
const ROOT_BASE = "/";

/** @hime5 plover.website.bucket-location */
const BUCKET_LOCATION = "apac";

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
      base?: string;
    }>;

/**
 * @stability experimental
 * @hime5 plover.website.plover-bindings
 */
export type PloverBindings = Readonly<{
  REQUEST_METRICS: AnalyticsEngine.Dataset;
  PLOVER_SOURCEMAPS_BUCKET: Output<string>;
  PLOVER_BASE: string;
  PLOVER_PROBE_SECRET: SecretsStore.Secret;
}>;

/** @stability experimental */
export type Deployed<Bindings extends Workers.WorkerBindingProps = PloverBindings> = Effect.Effect<
  Workers.Worker<{
    [
      Name in keyof Workers.NormalizedBindings<
        PloverBindings & Bindings,
        Workers.WorkerAssetsConfig
      >
    ]: Workers.NormalizedBindings<PloverBindings & Bindings, Workers.WorkerAssetsConfig>[Name];
  }>,
  never,
  Providers | Provider<ClientSourceMapsResource> | PloverProbeSecret
>;

/** @hime5 plover.website.traced */
const TRACED: NonNullable<Workers.WorkerProps["observability"]> = {
  enabled: true,
  logs: { enabled: true, invocationLogs: false, headSamplingRate: 1 },
  traces: { enabled: true },
};

/** @hime5 plover.website.website-tag */
const WEBSITE_TAG = "plover-website";

const sourceMapsBucket = (id: string): Effect.Effect<R2.Bucket, never, Providers> =>
  R2.Bucket(`${id}SourceMaps`, { locationHint: BUCKET_LOCATION }).pipe(RemovalPolicy.protect());

const assetsHashOf = (hash: Workers.Worker["hash"]): Output<string | undefined> =>
  hash.pipe(
    map((hashes) =>
      Option.fromUndefinedOr(hashes).pipe(
        Option.flatMap(({ assets }) => Option.fromUndefinedOr(assets)),
        Option.getOrUndefined,
      ),
    ),
  );

/** @stability experimental */
export function website<const Bindings extends Workers.WorkerBindingProps>(
  id: string,
  props: WebsiteProps<Bindings> & Readonly<{ env: Bindings }>,
): Deployed<Bindings>;
export function website(id: string, props: Omit<WebsiteProps, "env">): Deployed;

export function website(
  id: string,
  { assets, env, limits, base = ROOT_BASE, ...props }: WebsiteProps,
): Deployed<Workers.WorkerBindingProps> {
  return Effect.gen(function* deployWebsite() {
    const REQUEST_METRICS = yield* AnalyticsEngine.Dataset("RequestMetrics", {
      dataset: REQUEST_METRICS_DATASET,
    });
    const bucket = yield* sourceMapsBucket(id);
    const PLOVER_PROBE_SECRET = yield* yield* PloverProbeSecret;
    const own: PloverBindings = {
      REQUEST_METRICS,
      PLOVER_SOURCEMAPS_BUCKET: bucket.bucketName,
      PLOVER_BASE: base,
      PLOVER_PROBE_SECRET,
    };
    const mergedEnv: PloverBindings & Workers.WorkerBindingProps = Option.match(
      Option.fromUndefinedOr(env),
      { onNone: () => own, onSome: (bindings) => ({ ...own, ...bindings }) },
    );
    const worker = yield* Website.Vite<PloverBindings & Workers.WorkerBindingProps>(id, {
      ...props,
      tags: [WEBSITE_TAG],
      env: mergedEnv,
      compatibility: { date: compatibility.date, flags: [...compatibility.flags] },
      limits: { ...limits, cpuMs: limits.cpuMs },
      logpush: true,
      observability: TRACED,
      assets: { ...assets, notFoundHandling: "404-page" },
    });
    yield* ClientSourceMaps(`${id}ClientSourceMaps`, {
      bucketName: bucket.bucketName,
      base,
      worker: {
        id,
        name: worker.workerName,
        url: worker.url,
        versionId: worker.versionId,
        assets: assetsHashOf(worker.hash),
      },
      props: worker.Props,
    });
    return worker;
  });
}
