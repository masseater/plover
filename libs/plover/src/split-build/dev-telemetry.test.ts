import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Option, Path } from "effect";
import { expect, test } from "vite-plus/test";

import { appended, signalOf } from "./dev-telemetry.ts";

/** @hime5 plover.dev-telemetry.test.base */
const BASE = "/app/";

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

test("each telemetry request is appended to .plover/telemetry as one JSON line, and .plover is ignored by git", () =>
  Effect.gen(function* kept() {
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const root = yield* fs.makeTempDirectoryScoped();
    const signal = { name: "traces", path: "/app/_otlp/v1/traces" } as const;
    yield* appended(root, signal, SPANS);
    yield* appended(root, signal, SPANS);
    const traces = yield* fs.readFileString(
      path.join(root, ".plover", "telemetry", "traces.jsonl"),
    );
    const ignore = yield* fs.readFileString(path.join(root, ".plover", ".gitignore"));

    expect({ traces, ignore }).toStrictEqual({
      traces: '{"resourceSpans":[]}\n{"resourceSpans":[]}\n',
      ignore: "*\n",
    });
  }).pipe(Effect.scoped, Effect.provide(nodeServices), Effect.runPromise));
