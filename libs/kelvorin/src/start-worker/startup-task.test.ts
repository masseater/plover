import { pathToFileURL } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { Config, Effect, FileSystem, Option, Path, Predicate, Schema, String as Str } from "effect";
import type { PlatformError, Scope } from "effect";
import { expect } from "vite-plus/test";

import { workerStarts } from "./bundled-worker.ts";

/** @hime5 kelvorin.startup-task.test.startup */
type Startup = (main: URL) => Promise<unknown>;

/** @hime5 kelvorin.startup-task.test.timeout */
const TIMEOUT = 120_000;

/** @hime5 kelvorin.startup-task.test.candidate-variable */
const CANDIDATE_VARIABLE = "KELVORIN_CHECK_WORKER_STARTUP_CANDIDATE";

/** @hime5 kelvorin.startup-task.test.export-name */
const EXPORT_NAME = "startup";

/** @hime5 kelvorin.startup-task.test.starts */
const STARTS =
  'import { env } from "cloudflare:workers"; export default { fetch: () => Response.json(env) };';

/** @hime5 kelvorin.startup-task.test.reason */
const REASON = "thrown while the Worker loads";

/** @hime5 kelvorin.startup-task.test.throws */
const THROWS = `${STARTS} throw new Error("${REASON}");`;

const taggedError = Schema.TaggedError;

class GradeError extends taggedError<GradeError, { readonly brand: unique symbol }>()(
  "GradeError",
  { message: Schema.String },
) {}

const failedWith =
  (message: string) =>
  (cause: unknown): GradeError =>
    GradeError.make({ message: `${message}: ${String(cause)}` });

/** @hime5 kelvorin.startup-task.test.services */
type Services = FileSystem.FileSystem | Path.Path | Scope.Scope;

const workerOf = (source: string): Effect.Effect<URL, PlatformError.PlatformError, Services> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped();
    const main = path.join(directory, "worker.ts");
    yield* fs.writeFileString(main, source);
    return pathToFileURL(main);
  });

const grade = (
  startup: Startup,
): Effect.Effect<void, GradeError | PlatformError.PlatformError, Services> =>
  Effect.gen(function* graded() {
    const starts = yield* workerOf(STARTS);
    yield* Effect.tryPromise({
      try: () => startup(starts),
      catch: failedWith("a Worker that starts was refused"),
    });
    const throws = yield* workerOf(THROWS);
    const refused = yield* Effect.tryPromise({
      try: () => startup(throws),
      catch: failedWith("refused"),
    }).pipe(
      Effect.as("the Worker that throws was accepted"),
      Effect.catchTag("GradeError", ({ message }) => Effect.succeed(message)),
    );
    yield* Effect.filterOrFail(
      Effect.succeed(refused),
      Str.includes(REASON),
      failedWith("the error of the runtime is missing"),
    );
  });

const isStartup = (value: unknown): value is Startup => Predicate.isFunction(value);

const loaded = (file: string): Effect.Effect<Startup, GradeError> =>
  Effect.tryPromise({
    try: (): Promise<unknown> => import(pathToFileURL(file).href),
    catch: failedWith(`could not import ${file}`),
  }).pipe(
    Effect.map((module) => Predicate.hasProperty(module, EXPORT_NAME) && module[EXPORT_NAME]),
    Effect.filterOrFail(isStartup, () =>
      GradeError.make({ message: `${file} must export ${EXPORT_NAME}` }),
    ),
  );

/** @hime5 kelvorin.startup-task.test.candidate */
const candidate = Config.option(Config.String(CANDIDATE_VARIABLE)).pipe(
  Effect.orElseSucceed(() => Option.none<string>()),
);

const imported: Startup = (main) => import(main.href);

layer(nodeServices, { excludeTestServices: true })("skill task: check-worker-startup", (it) => {
  it.effect("accepts workerStarts", () => grade(workerStarts), TIMEOUT);

  it.effect(
    `grades the module in ${CANDIDATE_VARIABLE}`,
    () =>
      candidate.pipe(
        Effect.flatMap(
          Option.match({
            onNone: () => Effect.void,
            onSome: (file) => loaded(file).pipe(Effect.flatMap(grade)),
          }),
        ),
      ),
    TIMEOUT,
  );

  it.effect(
    "rejects a solution that imports the entry in Node.js",
    () =>
      Effect.gen(function* inNode() {
        const { message } = yield* grade(imported).pipe(Effect.flip);

        expect(message).toContain("a Worker that starts was refused");
      }),
    TIMEOUT,
  );
});
