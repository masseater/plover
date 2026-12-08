import { pathToFileURL } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path } from "effect";
import { expect, test } from "vite-plus/test";

import { workerStarts } from "./bundled-worker.ts";

/** @hime5 plover.bundled-worker.test.answers */
const ANSWERS = 'export default { fetch: () => new Response("ok") };';

/** @hime5 plover.bundled-worker.test.throws */
const THROWS = `throw new Error("thrown while loading");\n${ANSWERS}`;

/** @hime5 plover.bundled-worker.test.bundling */
const BUNDLING = { timeout: 120_000 };

const startsWith = (source: string): Promise<void> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped();
    const main = path.join(directory, "worker.ts");
    yield* fs.writeFileString(main, source);
    return yield* Effect.promise(() => workerStarts(pathToFileURL(main)));
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("a Worker bundled the way alchemy deploys it starts", BUNDLING, () =>
  expect(startsWith(ANSWERS)).resolves.toBeUndefined(),
);

test("a Worker that throws while loading fails to start with the runtime's error", BUNDLING, () =>
  expect(startsWith(THROWS)).rejects.toThrow("thrown while loading"),
);
