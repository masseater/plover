import type { BindingHook } from "@alchemy.run/cloudflare-runtime/core/PluginContext";
import { Runtime } from "@alchemy.run/cloudflare-runtime/core/Runtime";
import { layerRuntime } from "@alchemy.run/cloudflare-runtime/core/RuntimeServices";
import type { BindingServices } from "@alchemy.run/cloudflare-runtime/core/RuntimeServices";
import type { RuntimeWorker } from "@alchemy.run/cloudflare-runtime/core/RuntimeWorker";
import { Credentials } from "@distilled.cloud/cloudflare/Credentials";
import { layerUndici } from "@effect/platform-node/NodeHttpClient";
import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { tailRuntimeEnv, tailWorker } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { ConfigProvider, Effect, FileSystem, Layer } from "effect";
import { HttpClient, HttpClientRequest } from "effect/http";

/** @hime5 workers-otel.vitest-setup.no-account */
const noAccount = Effect.die(new Error("A Worker under test must not reach Cloudflare."));

/** @hime5 workers-otel.vitest-setup.own-registry */
const ownRegistry = ConfigProvider.layerAdd(
  Effect.gen(function* registry() {
    const fs = yield* FileSystem.FileSystem;
    const directory = yield* fs.makeTempDirectoryScoped();
    return ConfigProvider.fromUnknown({ XDG_STATE_HOME: directory });
  }).pipe(Effect.orDie),
  { asPrimary: true },
);

/** @hime5 workers-otel.vitest-setup.local-runtime */
const localRuntime = layerRuntime({ api: { accountId: noAccount } }).pipe(
  Layer.provide(Layer.succeed(Credentials, noAccount)),
  Layer.provide(ownRegistry),
  Layer.provideMerge(layerUndici),
  Layer.provideMerge(nodeServices),
);

/** @hime5 workers-otel.vitest-setup.traced-app */
type TracedApp = Readonly<{
  name: string;
  modules: RuntimeWorker["modules"];
  bindings?: readonly BindingHook<BindingServices>[];
}>;

const startedApp = Effect.fn(function* startedApp({ name, modules, bindings = [] }: TracedApp) {
  const runtime = yield* Runtime;
  const tail = yield* tailWorker({ serviceName: name });
  yield* runtime.start(tail);
  const { origin } = yield* runtime.start({
    name,
    compatibilityDate: tail.compatibilityDate,
    compatibilityFlags: [],
    bindings: [...bindings],
    modules,
    streamingTails: [tail.name],
    workerd: { env: tailRuntimeEnv() },
  });
  const client = yield* HttpClient.HttpClient;
  return {
    origin,
    client: client.pipe(HttpClient.mapRequest(HttpClientRequest.prependUrl(origin))),
  };
});

/** @hime5 workers-otel.vitest-setup.workers-under-test */
const environment = { localRuntime, startedApp } as const;

declare global {
  var workersUnderTest: typeof environment;
}

globalThis.workersUnderTest = environment;
