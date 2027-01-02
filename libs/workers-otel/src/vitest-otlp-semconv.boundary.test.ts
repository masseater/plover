import { fileURLToPath } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, ManagedRuntime, Path, Stream } from "effect";
import type { PlatformError, Scope } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect, test } from "vite-plus/test";

import { setup } from "./vitest-otlp-semconv.ts";

/** @hime5 workers-otel.test.vitest-otlp-semconv.services */
const services = ManagedRuntime.make(nodeServices);

afterAll(() => services.dispose());

/** @hime5 workers-otel.test.vitest-otlp-semconv.success */
const SUCCESS = 0;

/** @hime5 workers-otel.test.vitest-otlp-semconv.failure */
const FAILURE = 1;

/** @hime5 workers-otel.test.vitest-otlp-semconv.fixture-timeout */
const FIXTURE_TIMEOUT_MILLIS = 180_000;

/** @hime5 workers-otel.test.vitest-otlp-semconv.ended-timeout */
const ENDED_TIMEOUT_MILLIS = 60_000;

const resolveModule = (specifier: string): string => fileURLToPath(import.meta.resolve(specifier));

const viteConfigSource = (
  semconv: string,
): string => `import { otlp } from "${resolveModule("@r_masseater/workers-otel/vitest-otlp")}";
import { defineConfig } from "${resolveModule("vite-plus")}";

export default defineConfig({
  plugins: [otlp({ semconv: ${semconv} })],
  test: { include: ["semconv.test.ts"] },
});
`;

/** @hime5 workers-otel.test.vitest-otlp-semconv.test-source */
const SEMCONV_TEST_SOURCE = `import { waitForSpans } from "${resolveModule("@r_masseater/workers-otel/vitest-otlp")}";
import { Effect, Layer, ManagedRuntime } from "${resolveModule("effect")}";
import { FetchHttpClient } from "${resolveModule("effect/http")}";
import { Otlp, OtlpSerialization } from "${resolveModule("effect/observability")}";
import { test } from "vite-plus/test";

const SPAN_NAME = "work";
const HTTP_OK = 200;

const telemetry = Otlp.layerFromConfig({ resource: { serviceName: "semconv-fixture" } }).pipe(
  Layer.provide(OtlpSerialization.layerJson),
  Layer.provide(FetchHttpClient.layer),
);

const expectSpanExported = (attributes: Readonly<Record<string, unknown>>): Promise<void> =>
  Effect.gen(function* spanExport() {
    const runtime = ManagedRuntime.make(telemetry);
    const context = yield* runtime.contextEffect;
    yield* Effect.provideContext(Effect.withSpan(Effect.void, SPAN_NAME, { attributes }), context);
    yield* runtime.disposeEffect;
    yield* waitForSpans({ where: (span) => span.name === SPAN_NAME });
  }).pipe(Effect.runPromise);

test("conforming", () => expectSpanExported({ "http.response.status_code": HTTP_OK }));

test("violating", () => expectSpanExported({ "http.response.status_code": String(HTTP_OK) }));
`;

/** @hime5 workers-otel.test.vitest-otlp-semconv.broken-weaver */
const BROKEN_WEAVER = `#!/usr/bin/env node
import { createServer } from "node:http";
const port = Number(process.argv[process.argv.indexOf("--admin-port") + 1]);
createServer((request, response) => {
  response.statusCode = request.url === "/report" ? 500 : 200;
  response.end("{}");
}).listen(port, "127.0.0.1");
`;

/** @hime5 workers-otel.test.vitest-otlp-semconv.executable */
const EXECUTABLE = 0o755;

/** @hime5 workers-otel.test.vitest-otlp-semconv.run */
interface Run {
  readonly exitCode: number;
  readonly output: string;
}

const createSemconvProject = Effect.fn(function* createSemconvProject(
  semconv: string,
): Effect.fn.Return<
  string,
  PlatformError.PlatformError,
  FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const root = yield* fs.makeTempDirectoryScoped({ prefix: "workers-otel-semconv-" });
  const scopeDir = path.join(root, "node_modules", "@r_masseater");
  yield* fs.makeDirectory(scopeDir, { recursive: true });
  yield* fs.symlink(path.resolve(import.meta.dirname, ".."), path.join(scopeDir, "workers-otel"));
  yield* fs.writeFileString(path.join(root, "vite.config.ts"), viteConfigSource(semconv));
  yield* fs.writeFileString(path.join(root, "semconv.test.ts"), SEMCONV_TEST_SOURCE);
  return root;
});

/** @hime5 workers-otel.test.vitest-otlp-semconv.on */
const ON = "true";

const runFixture = Effect.fn(function* runFixture(
  fixture: string,
  semconv: string = ON,
): Effect.fn.Return<
  Run,
  PlatformError.PlatformError,
  ChildProcessSpawner.ChildProcessSpawner | FileSystem.FileSystem | Path.Path | Scope.Scope
> {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const root = yield* createSemconvProject(semconv);
  const handle = yield* spawner.spawn(
    ChildProcess.make("vp", ["test", "run", "--root", root, "-t", fixture], {
      cwd: import.meta.dirname,
    }),
  );
  const output = yield* handle.all.pipe(Stream.decodeText, Stream.mkString);
  return { exitCode: yield* handle.exitCode, output };
});

test(
  "telemetry that follows the semantic conventions passes the run",
  () =>
    Effect.gen(function* conforming() {
      const run = yield* runFixture("conforming");

      expect(run).toMatchObject({ exitCode: SUCCESS });
    }).pipe(Effect.scoped, services.runPromise),
  FIXTURE_TIMEOUT_MILLIS,
);

test(
  "a violation of the semantic conventions fails the run and names the finding",
  () =>
    Effect.gen(function* violating() {
      const run = yield* runFixture("violating");

      expect(setup).toBeTypeOf("function");
      expect(run.exitCode).toBe(FAILURE);
      expect(run.output).toContain(
        "violation type_mismatch: Attribute 'http.response.status_code' has type 'string'",
      );
    }).pipe(Effect.scoped, services.runPromise),
  FIXTURE_TIMEOUT_MILLIS,
);

test(
  "a weaver that ends at once fails the run without the wait for its start",
  () =>
    Effect.gen(function* endedWeaver() {
      const run = yield* runFixture("conforming", '{ weaver: "true" }');

      expect(run.exitCode).toBe(FAILURE);
      expect(run.output).toContain("weaver did not start");
    }).pipe(Effect.scoped, services.runPromise),
  ENDED_TIMEOUT_MILLIS,
);

test(
  "a weaver that answers its report with an error fails the run",
  () =>
    Effect.gen(function* brokenWeaver() {
      const fs = yield* FileSystem.FileSystem;
      const directory = yield* fs.makeTempDirectoryScoped();
      const weaver = `${directory}/weaver.mjs`;
      yield* fs.writeFileString(weaver, BROKEN_WEAVER);
      yield* fs.chmod(weaver, EXECUTABLE);
      const run = yield* runFixture("conforming", `{ weaver: "${weaver}" }`);

      expect(run.output).toContain("StatusCode");
      expect(run.exitCode).toBe(FAILURE);
    }).pipe(Effect.scoped, services.runPromise),
  ENDED_TIMEOUT_MILLIS,
);
