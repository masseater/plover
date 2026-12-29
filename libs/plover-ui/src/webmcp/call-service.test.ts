import { Effect } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";
import type { HttpClientError } from "effect/http";
import { expect, test } from "vite-plus/test";

import { callService } from "./call-service.ts";

/** @hime5 plover.webmcp.call-service-test.failed */
type Failed = HttpClientError.HttpClientError;

/** @hime5 plover.webmcp.call-service-test.refused */
const REFUSED = 400;

/** @hime5 plover.webmcp.call-service-test.refusing */
const refusing = HttpClient.makeWith<Failed, never, Failed, never>(
  Effect.map((request) =>
    HttpClientResponse.fromWeb(request, new Response("title is empty", { status: REFUSED })),
  ),
  Effect.succeed,
);

test("a call that the server refuses fails with the server's reason", () =>
  Effect.gen(function* refused() {
    const failure = yield* callService({ base: "/", key: "notes/Add", query: false })({}).pipe(
      Effect.provideService(HttpClient.HttpClient, refusing),
      Effect.asVoid,
      Effect.flip,
    );

    expect(failure.message).toBe("HTTP 400 notes/Add\ntitle is empty");
  }).pipe(Effect.runPromise));
