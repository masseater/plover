import { D1, R2Bucket, Text } from "@alchemy.run/cloudflare-runtime/core/bindings";
import type { BindingHook } from "@alchemy.run/cloudflare-runtime/core/PluginContext";
import type { BindingServices } from "@alchemy.run/cloudflare-runtime/core/RuntimeServices";
import type {
  RuntimeWorker,
  WorkerdLogging,
} from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import { Array as Arr, Effect, Record as Rec, pipe } from "effect";

import { serviceOf } from "./edge.ts";
import type { Answer } from "./edge.ts";
import type { ServedAssets } from "./served-assets.ts";

/** @hime5 kelvorin.worker-under-test.compatibility */
type Compatibility = Readonly<{ date: string; flags: readonly string[] }>;

/** @hime5 kelvorin.worker-under-test.hook */
type Hook = BindingHook<BindingServices>;

/**
 * @hime5 kelvorin.worker-under-test.worker
 * @stability experimental
 */
export type WorkerUnderTest = Readonly<{
  name: string;
  modules: RuntimeWorker["modules"];
  compatibility: Compatibility;
  bindings?: readonly Hook[];
  vars?: Readonly<Record<string, string>>;
  databases?: Readonly<Record<string, string>>;
  buckets?: readonly string[];
  services?: Readonly<Record<string, string>>;
  assets?: ServedAssets;
  answer?: Answer;
  tracedAs?: string;
  logging?: WorkerdLogging;
}>;

/** @internal */
export const bindingsOf = ({
  bindings = [],
  vars = {},
  databases = {},
  buckets = [],
  services = {},
}: WorkerUnderTest): readonly Hook[] => [
  ...bindings,
  ...pipe(
    Rec.toEntries(vars),
    Arr.map(([binding, value]) => Text.local(binding, value)),
  ),
  ...pipe(
    Rec.keys(databases),
    Arr.map((binding) => D1.local({ binding })),
  ),
  ...pipe(
    buckets,
    Arr.map((binding) => R2Bucket.local({ binding })),
  ),
  ...pipe(
    Rec.keys(services),
    Arr.map((binding) => Effect.succeed({ name: binding, service: { name: serviceOf(binding) } })),
  ),
];
