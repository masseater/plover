import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import type { PlatformError } from "effect";
import { Effect, ManagedRuntime } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, test } from "vite-plus/test";

import { waitForSpans } from "./vitest-otlp.ts";

type WaitError = Effect.Error<ReturnType<typeof waitForSpans>>;
type ReceivedSpan = Effect.Success<ReturnType<typeof waitForSpans>>[number];

/** @hime5 workers-otel.test.vitest-otlp-subprocess.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 workers-otel.test.vitest-otlp-subprocess.child-script */
const CHILD_SCRIPT = `
  import { Effect, Layer } from "effect";
  import { FetchHttpClient } from "effect/http";
  import { Otlp, OtlpSerialization } from "effect/observability";
  const telemetry = Otlp.layerFromConfig().pipe(
    Layer.provide(OtlpSerialization.layerProtobuf),
    Layer.provide(FetchHttpClient.layer),
  );
  await Effect.void.pipe(
    Effect.withSpan("child work", { attributes: { note: "x".repeat(4096) } }),
    Effect.provide(telemetry),
    Effect.runPromise,
  );
`;

const runChild = (
  serviceName: string,
  env: Readonly<Record<string, string>> = {},
): Effect.Effect<
  ChildProcessSpawner.ExitCode,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner
> =>
  ChildProcessSpawner.ChildProcessSpawner.pipe(
    Effect.flatMap((spawner) =>
      spawner.exitCode(
        ChildProcess.make(process.execPath, ["--input-type=module", "-e", CHILD_SCRIPT], {
          cwd: import.meta.dirname,
          env: { ...env, OTEL_SERVICE_NAME: serviceName },
          extendEnv: true,
        }),
      ),
    ),
  );

const fromService = (serviceName: string): Effect.Effect<readonly ReceivedSpan[], WaitError> =>
  waitForSpans({ where: (span) => span.resource["service.name"] === serviceName });

test("a child process inherits the receiver through the environment", () =>
  Effect.gen(function* inherited() {
    yield* runChild("child-http");
    const spans = yield* fromService("child-http");

    expect(spans).toMatchObject([{ name: "child work" }]);
  }).pipe(services.runPromise));

test("gzip-compressed exports are read over HTTP", () =>
  Effect.gen(function* gzip() {
    yield* runChild("gzip-http", { OTEL_EXPORTER_OTLP_COMPRESSION: "gzip" });
    const spans = yield* fromService("gzip-http");

    expect(spans).toMatchObject([{ name: "child work" }]);
  }).pipe(services.runPromise));
