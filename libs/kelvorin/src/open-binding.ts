import { tailRuntimeEnv } from "@r_masseater/workers-otel/vitest-otlp/workers";
import { Effect, pipe } from "effect";
import { Miniflare } from "miniflare";
import type { MiniflareOptions } from "miniflare";
import { beforeAll } from "vite-plus/test";

type Env = Readonly<NonNullable<NonNullable<MiniflareOptions["workers"]>[number]["config"]["env"]>>;

/** @hime5 kelvorin.open-binding.timeout-millis */
const TIMEOUT_MILLIS = 60_000;

/** @hime5 kelvorin.open-binding.compatibility-date */
const COMPATIBILITY_DATE = "2026-12-01";

/** @hime5 kelvorin.open-binding.main-module */
const MAIN_MODULE = "worker.mjs";

/** @hime5 kelvorin.open-binding.empty-worker */
const EMPTY_WORKER = "export default { fetch: () => new Response(null) };";

const emptyWorker = (name: string, env: Env): Miniflare =>
  new Miniflare({
    workers: [
      {
        config: {
          name,
          compatibilityDate: COMPATIBILITY_DATE,
          manifest: {
            mainModule: MAIN_MODULE,
            modules: { [MAIN_MODULE]: { type: "esm", contents: EMPTY_WORKER } },
          },
          env,
        },
      },
    ],
    unsafeRuntimeEnv: tailRuntimeEnv(),
  });

type Asked<Binding> = Readonly<{
  name: string;
  env: Env;
  ready: (miniflare: Miniflare) => Effect.Effect<Binding>;
}>;

export const openBinding = <Binding>({
  name,
  env,
  ready,
}: Asked<Binding>): Effect.Effect<Binding> => {
  const opened = pipe(
    Effect.sync(() => emptyWorker(name, env)),
    Effect.flatMap(ready),
    Effect.cached,
    Effect.runSync,
  );

  beforeAll(() => Effect.runPromise(opened), TIMEOUT_MILLIS);

  return opened;
};
