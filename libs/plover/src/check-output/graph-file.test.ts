import { AppGraph } from "@r_masseater/plover-model/app-graph";
import { Effect, FileSystem, Path, Schema } from "effect";
import type { PlatformError } from "effect";
import { expect, test } from "vite-plus/test";

import { nodeServices } from "#/node-services.ts";

import { GRAPH_FILE, graphWritten } from "./graph-file.ts";

/** @hime5 plover.graph-file.test.graph */
const GRAPH = {
  base: "/",
  apps: [],
  services: [
    {
      key: "AddTodo",
      method: "POST",
      shape: "effect",
      access: "owner",
      dataClasses: ["pii"],
      invalidates: ["ListTodos"],
    },
  ],
  tables: [],
  destinations: { server: [], userSupplied: false },
  flags: [],
  optOut: {},
} as const;

/** @hime5 plover.graph-file.test.reasons */
const REASONS = { login: "nobody signs in" };

/** @hime5 plover.graph-file.test.snapshot */
const SNAPSHOT =
  '{"ddl":[{"name":"todos","entityType":"tables"},{"name":"todos_done","entityType":"indexes"},{"name":"notes","entityType":"tables"}]}';

/** @hime5 plover.graph-file.test.empty-snapshot */
const EMPTY_SNAPSHOT = '{"ddl":[]}';

const snapshotAt = (
  root: string,
  migration: string,
  text: string,
): Effect.Effect<void, PlatformError.PlatformError, FileSystem.FileSystem | Path.Path> =>
  Effect.gen(function* snapshot() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const directory = path.join(root, "drizzle", migration);
    yield* fs.makeDirectory(directory, { recursive: true });
    yield* fs.writeFileString(path.join(directory, "snapshot.json"), text);
  });

const decodeGraph = Schema.decodeUnknownEffect(Schema.fromJsonString(AppGraph));

test("the graph file lists the services, what the app opts out of and the tables of the newest drizzle snapshot", () =>
  Effect.gen(function* written() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    yield* snapshotAt(root, "20260101000000_first", EMPTY_SNAPSHOT);
    yield* snapshotAt(root, "20260201000000_second", SNAPSHOT);
    yield* fs.makeDirectory(path.join(root, "dist"));
    yield* graphWritten(root, { graph: GRAPH, optOut: REASONS });
    const graph = yield* fs
      .readFileString(path.join(root, "dist", GRAPH_FILE))
      .pipe(Effect.flatMap(decodeGraph));

    expect(graph).toStrictEqual({ ...GRAPH, tables: ["todos", "notes"], optOut: REASONS });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
