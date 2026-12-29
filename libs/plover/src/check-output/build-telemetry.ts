import type { Path } from "effect";
import { Array as Arr, Effect, Number as Num, pipe } from "effect";

import { hasExtension } from "#/build-files/index.ts";

import type { Asset } from "./platform-limits.ts";

/** @hime5 plover.build-telemetry.measured */
const MEASURED = ["js", "mjs", "css", "html", "wasm"];

const totalOf = (files: readonly Asset[]): number =>
  pipe(
    files,
    Arr.map((file) => file.bytes),
    Num.sumAll,
  );

const isMeasured = (file: Asset): boolean => hasExtension(...MEASURED)(file.path);

const fileSpan =
  (side: string) =>
  (file: Asset): Effect.Effect<void> =>
    Effect.void.pipe(
      Effect.withSpan("plover.build.file", {
        attributes: {
          "plover.build.side": side,
          "plover.build.file.path": file.path,
          "plover.build.file.bytes": file.bytes,
        },
      }),
    );

/** @internal */
export const measuredOutput = (
  client: readonly Asset[],
  worker: readonly Asset[],
): Effect.Effect<void, never, Path.Path> =>
  Effect.gen(function* measured() {
    yield* Effect.annotateCurrentSpan({
      "plover.build.client.files": client.length,
      "plover.build.client.bytes": totalOf(client),
      "plover.build.worker.files": worker.length,
      "plover.build.worker.bytes": totalOf(worker),
    });
    yield* Effect.forEach(pipe(client, Arr.filter(isMeasured)), fileSpan("client"), {
      concurrency: 1,
      discard: true,
    });
    yield* Effect.forEach(pipe(worker, Arr.filter(isMeasured)), fileSpan("worker"), {
      concurrency: 1,
      discard: true,
    });
  });
