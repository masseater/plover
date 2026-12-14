import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { withSqliteStore } from "@r_masseater/node-repo/sqlite-store";
import { Effect, FileSystem, Option, Path, Schema } from "effect";
import { SqlClient, SqlSchema } from "effect/sql";
import { expect, test } from "vite-plus/test";

import { appended, signalOf } from "./dev-telemetry.ts";

/** @hime5 plover.dev-telemetry.test.base */
const BASE = "/app/";

/** @hime5 plover.dev-telemetry.test.row */
const Row = Schema.Struct({ signal: Schema.String, body: Schema.String });

/** @hime5 plover.dev-telemetry.test.spans */
const SPANS = '{\n  "resourceSpans": []\n}';

test("in development, only POSTs to the telemetry paths under the base are kept", () => {
  expect([
    Option.map(
      signalOf(BASE, { method: "POST", url: "/app/_otlp/v1/traces?x=1" }),
      ({ name }) => name,
    ),
    Option.map(signalOf(BASE, { method: "POST", url: "/app/_reports" }), ({ name }) => name),
    signalOf(BASE, { method: "GET", url: "/app/_otlp/v1/logs" }),
    signalOf(BASE, { method: "POST", url: "/app/_api/ListTodos" }),
  ]).toStrictEqual([Option.some("traces"), Option.some("reports"), Option.none(), Option.none()]);
});

test("each telemetry request is kept in .plover/telemetry.db as one row of compact JSON, and .plover is ignored by git", () =>
  Effect.gen(function* kept() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    const signal = { name: "traces", path: "/app/_otlp/v1/traces" } as const;
    yield* appended(root, signal, SPANS);
    yield* appended(root, signal, SPANS);
    const file = path.join(root, ".plover", "telemetry.db");
    const traces = yield* Effect.gen(function* rows() {
      const sql = yield* SqlClient.SqlClient;
      const all = SqlSchema.findAll({
        Request: Schema.Void,
        Result: Row,
        execute: () => sql`SELECT signal, body FROM telemetry ORDER BY rowid`,
      });
      return yield* all();
    }).pipe(withSqliteStore({ file }));
    const ignore = yield* fs.readFileString(path.join(root, ".plover", ".gitignore"));

    expect({ traces, ignore }).toStrictEqual({
      traces: [
        { signal: "traces", body: '{"resourceSpans":[]}' },
        { signal: "traces", body: '{"resourceSpans":[]}' },
      ],
      ignore: "*\n",
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
