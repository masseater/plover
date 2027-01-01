import { layerRuntime } from "@alchemy.run/cloudflare-runtime/core/RuntimeServices";
import { Credentials } from "@distilled.cloud/cloudflare/Credentials";
import { layer as nodeChildProcessSpawner } from "@effect/platform-node-shared/NodeChildProcessSpawner";
import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { ConfigProvider, Effect, FileSystem, Layer } from "effect";
import { FetchHttpClient } from "effect/http";

/** @hime5 kelvorin.local-runtime.node-services */
const nodeServices = Layer.provideMerge(
  nodeChildProcessSpawner,
  Layer.mergeAll(nodeFileSystem, nodePath),
);

/** @hime5 kelvorin.local-runtime.no-account */
const noAccount = Effect.die(new Error("A Worker under test must not reach Cloudflare."));

/** @hime5 kelvorin.local-runtime.own-registry */
const ownRegistry = ConfigProvider.layerAdd(
  Effect.gen(function* registry() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    return ConfigProvider.fromUnknown({ XDG_STATE_HOME: directory });
  }).pipe(Effect.orDie),
  { asPrimary: true },
);

/**
 * @hime5 kelvorin.local-runtime.layer
 * @stability experimental
 */
export const localRuntime = layerRuntime({ api: { accountId: noAccount } }).pipe(
  Layer.provide(Layer.succeed(Credentials, noAccount)),
  Layer.provide(ownRegistry),
  Layer.provideMerge(FetchHttpClient.layer),
  Layer.provideMerge(nodeServices),
);
