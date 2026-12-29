import { pathToFileURL } from "node:url";

import { Effect, FileSystem, Path, Record as Rec } from "effect";
import { expect, test } from "vite-plus/test";

import { workerStarts } from "./bundled-worker.ts";
import { nodeServices } from "./node-services.ts";

/** @hime5 kelvorin.bundled-worker.test.answers */
const ANSWERS = 'export default { fetch: () => new Response("ok") };';

/** @hime5 kelvorin.bundled-worker.test.throws */
const THROWS = `throw new Error("thrown while loading");\n${ANSWERS}`;

/** @hime5 kelvorin.bundled-worker.test.bundling */
const BUNDLING = { timeout: 120_000 };

/** @hime5 kelvorin.bundled-worker.test.imports */
const IMPORTS = `import sql from "./schema.sql";
import bytes from "./bytes.bin";
import empty from "./empty.wasm";
if (typeof sql !== "string" || sql !== "CREATE TABLE notes (body TEXT);") {
  throw new Error("the SQL is not text");
}
if (!(bytes instanceof ArrayBuffer)) {
  throw new Error("the bytes are not data");
}
if (!(empty instanceof WebAssembly.Module)) {
  throw new Error("the module is not WebAssembly");
}
${ANSWERS}`;

/** @hime5 kelvorin.bundled-worker.test.imported-files */
const IMPORTED_FILES: Readonly<Record<string, Uint8Array>> = {
  "schema.sql": new TextEncoder().encode("CREATE TABLE notes (body TEXT);"),
  "bytes.bin": new TextEncoder().encode("bytes"),
  "empty.wasm": new TextEncoder().encode("\0asm\u0001\0\0\0"),
};

const startsWith = (
  source: string,
  files: Readonly<Record<string, Uint8Array>> = {},
): Promise<void> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped();
    const main = path.join(directory, "worker.ts");
    yield* fs.writeFileString(main, source);
    yield* Effect.forEach(
      Rec.toEntries(files),
      ([name, contents]) => fs.writeFile(path.join(directory, name), contents),
      { concurrency: 1, discard: true },
    );
    return yield* Effect.promise(() => workerStarts(pathToFileURL(main)));
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("a Worker bundled the way alchemy deploys it starts", BUNDLING, () =>
  expect(startsWith(ANSWERS)).resolves.toBeUndefined(),
);

test("a Worker that throws while loading fails to start with the runtime's error", BUNDLING, () =>
  expect(startsWith(THROWS)).rejects.toThrow("thrown while loading"),
);

test("a Worker that imports text, data and WebAssembly files starts", BUNDLING, () =>
  expect(startsWith(IMPORTS, IMPORTED_FILES)).resolves.toBeUndefined(),
);
