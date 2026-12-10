import { fileURLToPath } from "node:url";

import {
  getCompatibility,
  getToolingCompatibility,
} from "@alchemy.run/cloudflare/Workers/Compatibility";
import {
  WorkerBundle,
  workerBundleOptions,
} from "@alchemy.run/cloudflare/Workers/Sources/Rolldown";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Array as Arr, Effect, Option, Schema, String as Str, pipe } from "effect";
import type { Scope } from "effect";
import { Miniflare } from "miniflare";

const taggedError = Schema.TaggedError;

/** @internal */
export class WorkerStartFailed extends taggedError<
  WorkerStartFailed,
  { readonly brand: unique symbol }
>()("WorkerStartFailed", { message: Schema.String }, { identifier: "WorkerStartFailed" }) {}

/** @hime5 plover.bundled-worker.startup-stack */
const STARTUP_STACK = { name: "startup", stage: "test" };

/** @hime5 plover.bundled-worker.startup-id */
const STARTUP_ID = "startup";

/** @hime5 module-type */
const ModuleType = Schema.Literals(["ESModule", "CommonJS", "Text", "Data", "CompiledWasm"]);

/** @hime5 plover.bundled-worker.wasm */
const WASM = ".wasm";

/** @hime5 plover.bundled-worker.bundle-file */
type BundleFile = Readonly<{ path: string; content: string | Uint8Array; type?: string }>;

/** @hime5 plover.bundled-worker.worker-module */
type WorkerModule = Readonly<{
  type: typeof ModuleType.Type;
  path: string;
  contents: string | Uint8Array;
}>;

/** @hime5 plover.bundled-worker.compatibility */
type Compatibility = Readonly<{ date: string; flags: readonly string[] }>;

const moduleOf = (file: BundleFile): WorkerModule => ({
  type: pipe(
    Option.fromNullishOr(file.type),
    Option.flatMap(Schema.decodeUnknownOption(ModuleType)),
    Option.orElse(() =>
      Option.liftPredicate("CompiledWasm" as const, () => pipe(file.path, Str.endsWith(WASM))),
    ),
    Option.getOrElse(() => "ESModule" as const),
  ),
  path: file.path,
  contents: file.content,
});

const failed = (main: URL, cause: unknown): WorkerStartFailed =>
  WorkerStartFailed.make({
    message: `${fileURLToPath(main)} does not start when bundled the way alchemy deploys it:\n${String(cause)}`,
  });

const bundled = Effect.fn("workerStarts.bundle")(function* bundle(main: URL) {
  const props = { main: fileURLToPath(main), isExternal: true };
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

const started = (
  main: URL,
  modules: readonly WorkerModule[],
  compatibility: Compatibility,
): Effect.Effect<Miniflare, WorkerStartFailed, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.sync(
      () =>
        new Miniflare({
          modules: Arr.copy(modules),
          compatibilityDate: compatibility.date,
          compatibilityFlags: [...compatibility.flags],
          unsafeRuntimeEnv: tailRuntimeEnv,
        }),
    ),
    (miniflare) => Effect.promise(() => miniflare.dispose()),
  ).pipe(
    Effect.tap((miniflare) =>
      Effect.tryPromise({ try: () => miniflare.ready, catch: (cause) => failed(main, cause) }),
    ),
  );

/** @internal */
export const workerStarts = (main: URL): Promise<void> =>
  Effect.runPromise(
    bundled(main).pipe(
      Effect.mapError((cause) => failed(main, cause)),
      Effect.flatMap(({ modules, compatibility }) => started(main, modules, compatibility)),
      Effect.asVoid,
      Effect.scoped,
      Effect.provide(nodeServices),
    ),
  );
