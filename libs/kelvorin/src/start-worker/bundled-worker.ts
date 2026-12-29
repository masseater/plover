import { fileURLToPath } from "node:url";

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
  Array as Arr,
  Effect,
  Option,
  Predicate,
  Record as Rec,
  Schema,
  String as Str,
  pipe,
} from "effect";
import type { Scope } from "effect";
import { Miniflare } from "miniflare";
import type { MiniflareOptions } from "miniflare";

import { nodeServices } from "./node-services.ts";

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

/** @hime5 kelvorin.bundled-worker.manifest-type */
const MANIFEST_TYPES: Readonly<Record<string, WorkerModule["type"]>> = {
  Text: "text",
  Data: "data",
  CompiledWasm: "wasm",
};

/** @hime5 kelvorin.bundled-worker.extension-type */
const EXTENSION_TYPES: readonly (readonly [extension: string, type: WorkerModule["type"]])[] = [
  [".txt", "text"],
  [".html", "text"],
  [".sql", "text"],
  [".bin", "data"],
  [".wasm", "wasm"],
];

type Manifest = NonNullable<NonNullable<MiniflareOptions["workers"]>[number]["config"]["manifest"]>;

/** @hime5 kelvorin.bundled-worker.worker-module */
type WorkerModule = Readonly<{
  type: Manifest["modules"][string]["type"];
  path: string;
  contents: string | Uint8Array<ArrayBuffer>;
}>;

/** @hime5 kelvorin.bundled-worker.compatibility */
type Compatibility = Readonly<{ date: string; flags: readonly string[] }>;

const ownedContents = (content: string | Uint8Array): string | Uint8Array<ArrayBuffer> => {
  if (Predicate.isString(content)) {
    return content;
  }
  return Uint8Array.from(content);
};

const manifestOf = (modules: readonly WorkerModule[]): Manifest => ({
  mainModule: pipe(
    Arr.head(modules),
    Option.map(({ path }) => path),
    Option.getOrElse(() => ""),
  ),
  modules: Rec.fromEntries(
    pipe(
      modules,
      Arr.map(({ path, type, contents }) => [path, { type, contents }] as const),
    ),
  ),
});

const typeByExtension = (path: string): Option.Option<WorkerModule["type"]> =>
  pipe(
    EXTENSION_TYPES,
    Arr.findFirst(([extension]) => pipe(path, Str.endsWith(extension))),
    Option.map(([, type]) => type),
  );

const moduleOf = (file: BundleFile): WorkerModule => ({
  type: pipe(
    Option.fromNullishOr(file.type),
    Option.flatMap((type) => Rec.get(MANIFEST_TYPES, type)),
    Option.orElse(() => typeByExtension(file.path)),
    Option.getOrElse(() => "esm" as const),
  ),
  path: file.path,
  contents: ownedContents(file.content),
});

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

const started = (
  main: URL,
  modules: readonly WorkerModule[],
  compatibility: Compatibility,
): Effect.Effect<Miniflare, WorkerStartFailed, Scope.Scope> =>
  Effect.acquireRelease(
    Effect.sync(
      () =>
        new Miniflare({
          workers: [
            {
              config: {
                name: STARTUP_ID,
                compatibilityDate: compatibility.date,
                compatibilityFlags: [...compatibility.flags],
                manifest: manifestOf(modules),
              },
            },
          ],
          unsafeRuntimeEnv: tailRuntimeEnv(),
        }),
    ),
    (miniflare) => Effect.promise(() => miniflare.dispose()),
  ).pipe(
    Effect.tap((miniflare) =>
      Effect.tryPromise({ try: () => miniflare.ready, catch: (cause) => failed(main, cause) }),
    ),
  );

const startsBundled = (main: URL, isExternal: boolean): Promise<void> =>
  Effect.runPromise(
    bundled(main, isExternal).pipe(
      Effect.mapError((cause) => failed(main, cause)),
      Effect.flatMap(({ modules, compatibility }) => started(main, modules, compatibility)),
      Effect.asVoid,
      Effect.scoped,
      Effect.provide(nodeServices),
    ),
  );

/** @stability experimental */
export const workerStarts = (main: URL): Promise<void> => startsBundled(main, true);

/** @stability experimental */
export const effectWorkerStarts = (main: URL): Promise<void> => startsBundled(main, false);
