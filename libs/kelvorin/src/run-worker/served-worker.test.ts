import { Array as Arr, Effect, FileSystem, Path, Record as Rec, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { localRuntime, modulesIn, servedWorker } from "./index.ts";

/** @hime5 kelvorin.served-worker.test.built */
const BUILT = {
  "worker/index.js": `import { ask } from "./ask.js";
export default {
  async fetch(request, env) {
    const { results } = await env.DB.prepare("SELECT text FROM notes ORDER BY text").all();
    const answer = await ask();
    return Response.json({ url: request.url, notes: results, answer: await answer.json() });
  },
};`,
  "worker/ask.js":
    'export const ask = () => fetch("https://other.example.com/asked", { method: "POST", body: "hi" });',
  "migrations/0001_notes.sql": "CREATE TABLE notes (text TEXT);",
  "migrations/0002_rows.sql":
    "INSERT INTO notes VALUES ('a;b');\n--> statement-breakpoint\nINSERT INTO notes VALUES ('c');",
  "client/page.txt": "the page",
  "client/_headers": "/*\n  X-Frame-Options: DENY\n",
} as const;

/** @hime5 kelvorin.served-worker.test.served */
const served = Effect.gen(function* written() {
  const fs = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const directory = yield* fs.makeTempDirectoryScoped();
  yield* fs.makeDirectory(path.join(directory, "migrations"));
  yield* fs.makeDirectory(path.join(directory, "client"));
  yield* fs.makeDirectory(path.join(directory, "worker"));
  yield* pipe(
    Rec.toEntries(BUILT),
    Arr.map(([name, text]) => fs.writeFileString(path.join(directory, name), text)),
    Effect.all,
  );
  return yield* servedWorker({
    name: "built",
    modules: yield* modulesIn(path.join(directory, "worker"), "index.js"),
    compatibility: { date: "2026-11-17", flags: [] },
    databases: { DB: path.join(directory, "migrations") },
    assets: {
      directory: path.join(directory, "client"),
      runWorkerFirst: ["/notes"],
    },
    answer: (url, body) => ({ url, body }),
  });
});

test("a Worker sees the address asked for, its migrated database and the answers of the test", () =>
  Effect.gen(function* asked() {
    const { client } = yield* served;
    const response = yield* client.get("https://site.example.com/notes?page=1");
    const body = yield* response.json;

    expect(body).toStrictEqual({
      url: "https://site.example.com/notes?page=1",
      notes: [{ text: "a;b" }, { text: "c" }],
      answer: { url: "https://other.example.com/asked", body: "hi" },
    });
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));

test("a file of the site comes with the headers its _headers file sets", () =>
  Effect.gen(function* opened() {
    const { client } = yield* served;
    const response = yield* client.get("https://site.example.com/page.txt");
    const body = yield* response.text;

    expect(body).toBe("the page");
    expect(response.headers).toMatchObject({ "x-frame-options": "DENY" });
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));
