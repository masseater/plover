import { fileURLToPath, pathToFileURL } from "node:url";

import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path, Record as Rec } from "effect";
import { expect, test } from "vite-plus/test";

import { effectWorkerStarts, workerStarts } from "./bundled-worker.ts";

/** @hime5 kelvorin.bundled-worker.test.answers */
const ANSWERS = 'export default { fetch: () => new Response("ok") };';

/** @hime5 kelvorin.bundled-worker.test.thrown */
const THROWN = 'throw new Error("thrown while loading");';

/** @hime5 kelvorin.bundled-worker.test.throws */
const THROWS = `${THROWN}\n${ANSWERS}`;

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

/** @hime5 kelvorin.bundled-worker.test.effect-worker */
const EFFECT_WORKER = `import * as Cloudflare from "@alchemy.run/cloudflare";
import { Effect } from "effect";
import { HttpServerResponse } from "effect/http";
export default class Hello extends Cloudflare.Worker<Hello>()(
  "Hello",
  { main: import.meta.url },
  Effect.succeed({ fetch: HttpServerResponse.text("ok") }),
) {}`;

/** @hime5 kelvorin.bundled-worker.test.dependencies */
const DEPENDENCIES = fileURLToPath(new URL("../../node_modules", import.meta.url));

/** @hime5 kelvorin.bundled-worker.test.source */
interface Source {
  readonly text: string;
  readonly files?: Readonly<Record<string, Uint8Array>>;
}

const startsWith = (
  { text, files = {} }: Source,
  starts: typeof workerStarts = workerStarts,
): Promise<void> =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = yield* fs.makeTempDirectoryScoped({ directory: DEPENDENCIES });
    const main = path.join(directory, "worker.ts");
    yield* fs.writeFileString(main, text);
    yield* Effect.forEach(
      Rec.toEntries(files),
      ([name, contents]) => fs.writeFile(path.join(directory, name), contents),
      { concurrency: 1, discard: true },
    );
    return yield* Effect.promise(() => starts(pathToFileURL(main)));
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise);

test("a Worker bundled the way alchemy deploys it starts", BUNDLING, () =>
  expect(startsWith({ text: ANSWERS })).resolves.toBeUndefined(),
);

test("a Worker that throws while loading fails to start with the runtime's error", BUNDLING, () =>
  expect(startsWith({ text: THROWS })).rejects.toThrow("thrown while loading"),
);

test("a Worker that imports text, data and WebAssembly files starts", BUNDLING, () =>
  expect(startsWith({ text: IMPORTS, files: IMPORTED_FILES })).resolves.toBeUndefined(),
);

test("a Worker written as an Effect starts behind the entry alchemy generates", BUNDLING, () =>
  expect(startsWith({ text: EFFECT_WORKER }, effectWorkerStarts)).resolves.toBeUndefined(),
);

test("a Worker written as an Effect that throws while loading fails to start", BUNDLING, () =>
  expect(startsWith({ text: `${EFFECT_WORKER}\n${THROWN}` }, effectWorkerStarts)).rejects.toThrow(
    "thrown while loading",
  ),
);
