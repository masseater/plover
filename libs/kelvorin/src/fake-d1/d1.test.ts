import { layer as nodeFileSystem } from "@effect/platform-node-shared/NodeFileSystem";
import { layer as nodePath } from "@effect/platform-node-shared/NodePath";
import { layer } from "@effect/vitest";
import { Effect, Layer } from "effect";
import { expect } from "vite-plus/test";

import { makeD1 } from "./d1.ts";

/** @hime5 kelvorin.d1.test.timeout */
const TIMEOUT = 60_000;

/** @hime5 kelvorin.d1.test.fresh-notes */
const FRESH_NOTES = 0;

/** @hime5 kelvorin.d1.test.d1 */
const d1 = makeD1({
  migrations: new URL("./fixtures/migrations/", import.meta.url).href,
  tables: ["notes"],
});

/** @hime5 kelvorin.d1.test.note-count */
const noteCount = d1.database.pipe(
  Effect.flatMap((database) =>
    Effect.promise(() => database.prepare("SELECT count(*) AS count FROM notes").first("count")),
  ),
);

/** @hime5 kelvorin.d1.test.opens-again-after-close */
const opensAgainAfterClose = Effect.gen(function* opensAgainAfterClose() {
  const database = yield* d1.database;
  yield* Effect.promise(() => database.prepare("INSERT INTO notes (body) VALUES ('gone')").run());
  yield* d1.closeDatabase;
  const count = yield* noteCount;

  expect(count).toBe(FRESH_NOTES);
});

layer(Layer.mergeAll(nodeFileSystem, nodePath), { excludeTestServices: true })("fake D1", (it) => {
  it.effect(
    "opens a migrated database again after it is closed",
    () => opensAgainAfterClose,
    TIMEOUT,
  );
});
