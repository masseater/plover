import { Effect, Option } from "effect";
import type { Schema } from "effect";

import { ENTRY, asId, exists } from "#/app-files/index.ts";

import { lines, literal } from "./codegen.ts";
import type { Code } from "./codegen.ts";
import { configOf } from "./source-context.ts";
import type { Generated, Sources } from "./source-context.ts";
import { serviceNameOf } from "./sources.ts";

/** @hime5 plover.worker-module.server-runtime */
const SERVER_RUNTIME = "@r_masseater/plover/worker";

/** @hime5 plover.worker-module.bridge */
const BRIDGE = "@r_masseater/plover/bridge";

/** @hime5 plover.worker-module.alchemy-bridge */
const ALCHEMY_BRIDGE = "@alchemy.run/cloudflare/Bridge";

/**
 * @hime5 plover.worker-module.worker-module
 * @internal
 */
export interface WorkerModule {
  readonly entry: Option.Option<string>;
  readonly server: string;
  readonly bridge: string;
  readonly service: string;
  readonly stage: string;
}

const entrypointOf = (
  entry: Option.Option<string>,
  server: string,
): Effect.Effect<readonly string[], Schema.SchemaError> =>
  Option.match(entry, {
    onNone: () =>
      literal(server).pipe(
        Effect.map((quoted) => [
          `const entrypoint = loadedOnFirstRequest(() => import(${quoted}).then(({ server }) => server({})));`,
        ]),
      ),
    onSome: (file) =>
      literal(file).pipe(
        Effect.map((quoted) => [
          `const entrypoint = loadedOnFirstRequest(() => import(${quoted}).then(({ worker }) => worker));`,
        ]),
      ),
  });

/** @internal */
export const workerModule = ({ entry, server, bridge, service, stage }: WorkerModule): Code =>
  Effect.all(
    {
      app: entrypointOf(entry, server),
      runtime: literal(bridge),
      name: literal(service),
      phase: literal(stage),
    },
    { concurrency: 1 },
  ).pipe(
    Effect.map(({ app, runtime, name, phase }) =>
      lines([
        'import { WorkerEntrypoint, env } from "cloudflare:workers";',
        `import { makeWorkerBridge } from "${ALCHEMY_BRIDGE}";`,
        `import { installWorkerEnv, loadedOnFirstRequest } from ${runtime};`,
        "",
        "installWorkerEnv(env);",
        "",
        ...app,
        "",
        `const stack = { name: ${name}, stage: ${phase} };`,
        "export default makeWorkerBridge(WorkerEntrypoint, { entrypoint, stack });",
      ]),
    ),
  );

/** @internal */
export const workerSource = (sources: Sources): Generated =>
  Effect.gen(function* worker() {
    const config = yield* configOf(sources);
    const service = yield* serviceNameOf(config.root);
    const entry = yield* exists(config.root, ENTRY);
    const entryId = Option.filter(Option.some(asId(ENTRY)), () => entry);
    return yield* workerModule({
      entry: entryId,
      server: SERVER_RUNTIME,
      bridge: BRIDGE,
      service,
      stage: config.mode,
    });
  });
