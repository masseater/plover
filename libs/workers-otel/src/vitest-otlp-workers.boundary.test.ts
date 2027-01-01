import { KvNamespace } from "@alchemy.run/cloudflare-runtime/core/bindings";
import { localRuntime, servedWorker } from "@r_masseater/kelvorin/worker";
import { Array, Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { waitForLogs, waitForSpans } from "./vitest-otlp.ts";

/** @hime5 workers-otel.test.vitest-otlp-workers.app */
const APP = `export default {
  async fetch(request, env) {
    await env.CACHE.put("greeting", "hello");
    console.log("cached greeting");
    return new Response("ok");
  },
};`;

/** @hime5 workers-otel.test.vitest-otlp-workers.fetch-app */
const fetchApp = Effect.gen(function* fetchApp() {
  const { client, url } = yield* servedWorker({
    name: "app",
    tracedAs: "app",
    compatibility: { date: "2026-12-01", flags: [] },
    modules: [{ name: "app.mjs", type: "ESModule", content: APP }],
    bindings: [KvNamespace.local({ binding: "CACHE" })],
  });
  const response = yield* client.get("/");
  const text = yield* response.text;
  return { text, origin: url.origin };
});

test("a Worker's automatic spans and logs reach the receiver through a streaming tail worker", () =>
  Effect.gen(function* workerSpans() {
    const { text, origin } = yield* fetchApp;

    expect(text).toBe("ok");

    const servers = yield* waitForSpans({ where: (span) => span.name === "fetch" });
    const server = yield* Effect.fromOption(Array.head(servers));

    expect(server).toMatchObject({
      kind: "SPAN_KIND_SERVER",
      attributes: { "http.request.method": "GET", "url.full": `${origin}/` },
      resource: { "service.name": "app" },
    });

    const kv = yield* waitForSpans({ where: (span) => span.name === "kv_put" });

    expect(kv).toMatchObject([
      {
        kind: "SPAN_KIND_CLIENT",
        traceId: server.traceId,
        parentSpanId: server.spanId,
        attributes: { "db.system.name": "cloudflare-kv", "db.operation.name": "put" },
      },
    ]);

    const logs = yield* waitForLogs({ where: (record) => record.body === "cached greeting" });

    expect(logs).toMatchObject([{ severityText: "log", traceId: server.traceId }]);
  }).pipe(Effect.scoped, Effect.provide(localRuntime), Effect.runPromise));
