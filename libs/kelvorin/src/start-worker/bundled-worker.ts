import { fileURLToPath } from "node:url";

import { Runtime } from "@alchemy.run/cloudflare-runtime/core/Runtime";
import type { Module } from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import {
  getCompatibility,
  getToolingCompatibility,
} from "@alchemy.run/cloudflare/Workers/Compatibility";
import {
  WorkerBundle,
  workerBundleOptions,
} from "@alchemy.run/cloudflare/Workers/Sources/Rolldown";
import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import {
  flow,
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Schema,
  String as Str,
  Struct,
  pipe,
} from "effect";
import type { Layer } from "effect";

import { localRuntime } from "#/run-worker/index.ts";

const taggedError = Schema.TaggedError;

/** @internal */
export class WorkerStartFailed extends taggedError<
  WorkerStartFailed,
  { readonly brand: unique symbol }
>()("WorkerStartFailed", { message: Schema.String }, { identifier: "WorkerStartFailed" }) {}

/** @hime5 kelvorin.bundled-worker.startup-stack */
const STARTUP_STACK = { name: "startup", stage: "test" };

/** @hime5 kelvorin.bundled-worker.startup-id */
const STARTUP_ID = "startup";

/** @hime5 kelvorin.bundled-worker.bundle-file */
type BundleFile = Readonly<{ path: string; content: string | Uint8Array; type?: string }>;

/** @hime5 kelvorin.bundled-worker.module-marks */
const MODULE_MARKS = {
  Text: [".txt", ".html", ".sql"],
  Data: [".bin"],
  Wasm: ["CompiledWasm", ".wasm"],
} as const;

/** @hime5 kelvorin.bundled-worker.compatibility */
type Compatibility = Readonly<{ date: string; flags: readonly string[] }>;

const textOf = (content: string | Uint8Array): string => {
  if (Predicate.isString(content)) {
    return content;
  }
  return new TextDecoder().decode(content);
};

const bytesOf = (content: string | Uint8Array): Uint8Array => {
  if (Predicate.isString(content)) {
    return new TextEncoder().encode(content);
  }
  return content;
};

const marksOf = (type: keyof typeof MODULE_MARKS): readonly string[] => MODULE_MARKS[type];

const typeOf = ({ path, type }: BundleFile): keyof typeof MODULE_MARKS | "ESModule" =>
  pipe(
    Struct.keys(MODULE_MARKS),
    Arr.findFirst(
      (known) =>
        known === type ||
        pipe(
          marksOf(known),
          Arr.some((mark) => mark === type || pipe(path, Str.endsWith(mark))),
        ),
    ),
    Option.getOrElse(() => "ESModule" as const),
  );

const moduleOf = (file: BundleFile): Module => {
  const type = typeOf(file);
  if (type === "Data" || type === "Wasm") {
    return { name: file.path, type, content: bytesOf(file.content) };
  }
  return { name: file.path, type, content: textOf(file.content) };
};

const failed = (main: URL, cause: unknown): WorkerStartFailed =>
  WorkerStartFailed.make({
    message: `${fileURLToPath(main)} does not start when bundled the way alchemy deploys it:\n${String(cause)}`,
  });

const bundled = Effect.fn(function* bundle(main: URL, isExternal: boolean) {
  const props = { main: fileURLToPath(main), isExternal };
  const deployed = getCompatibility(props);
  const bundler = yield* WorkerBundle;
  const output = yield* bundler.build(
    workerBundleOptions({
      id: STARTUP_ID,
      props,
      compatibility: getToolingCompatibility(deployed, props.main),
      stack: STARTUP_STACK,
    }),
  );
  return { modules: pipe(output.files, Arr.map(moduleOf)), compatibility: deployed };
});

const started = Effect.fn(function* started(
  modules: readonly Module[],
  compatibility: Compatibility,
) {
  const runtime = yield* Runtime;
  yield* runtime.start({
    name: STARTUP_ID,
    compatibilityDate: compatibility.date,
    compatibilityFlags: [...compatibility.flags],
    bindings: [],
    modules,
    workerd: { env: tailRuntimeEnv() },
  });
});

const startsBundled = (
  main: URL,
  isExternal: boolean,
): Effect.Effect<void, WorkerStartFailed, Layer.Success<typeof localRuntime>> =>
  bundled(main, isExternal).pipe(
    Effect.flatMap(({ modules, compatibility }) => started(modules, compatibility)),
    Effect.mapError((cause) => failed(main, cause)),
    Effect.scoped,
  );

/** @stability experimental */
export const workerStarts: (main: URL) => Promise<void> = flow(
  (main: URL) => startsBundled(main, true),
  Effect.provide(localRuntime),
  Effect.runPromise,
);

/** @stability experimental */
export const effectWorkerStarts: (main: URL) => Promise<void> = flow(
  (main: URL) => startsBundled(main, false),
  Effect.provide(localRuntime),
  Effect.runPromise,
);
