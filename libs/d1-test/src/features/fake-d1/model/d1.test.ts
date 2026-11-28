import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { layer } from "@effect/vitest";
import { Effect } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { afterAll, expect } from "vite-plus/test";

import { makeD1 } from "./d1.ts";

const TIMEOUT = 60_000;
const RESTART_WAIT = "1 second";
const KEPT_NOTES = 1;
const FRESH_NOTES = 0;

const d1 = makeD1({
  migrations: new URL("./fixtures/migrations/", import.meta.url).href,
  tables: ["notes"],
});

const killWorkerd = Effect.gen(function* killWorkerd() {
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const pid = String(process.pid);
  yield* spawner.exitCode(ChildProcess.make("pkill", ["-KILL", "-x", "-P", pid, "workerd"]));
  yield* Effect.sleep(RESTART_WAIT);
});

const noteCount = d1.database.pipe(
  Effect.flatMap((database) =>
    Effect.promise(() => database.prepare("SELECT count(*) AS count FROM notes").first("count")),
  ),
);

const keepsWorkingAfterRestart = Effect.gen(function* keepsWorkingAfterRestart() {
  const database = yield* d1.database;
  yield* Effect.promise(() => database.prepare("INSERT INTO notes (body) VALUES ('kept')").run());
  yield* killWorkerd;
  const count = yield* noteCount;
  expect(count).toBe(KEPT_NOTES);
});

const opensAgainAfterClose = Effect.gen(function* opensAgainAfterClose() {
  const database = yield* d1.database;
  yield* Effect.promise(() => database.prepare("INSERT INTO notes (body) VALUES ('gone')").run());
  yield* d1.closeDatabase;
  const count = yield* noteCount;
  expect(count).toBe(FRESH_NOTES);
});

afterAll(() => Effect.runPromise(d1.closeDatabase));

layer(nodeServices, { excludeTestServices: true })("fake D1", (it) => {
  it.effect("keeps working after workerd restarts", () => keepsWorkingAfterRestart, TIMEOUT);
  it.effect(
    "opens a migrated database again after it is closed",
    () => opensAgainAfterClose,
    TIMEOUT,
  );
});
