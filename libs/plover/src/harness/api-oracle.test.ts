import type { AppGraphOf } from "@r_masseater/plover-model/app-graph";
import { IDEMPOTENCY_HEADER } from "@r_masseater/plover-model/remote-service";
import { RefusedCall } from "@r_masseater/plover-model/server-failures";
import { Array as Arr, Effect, Option, Random, Schema, pipe } from "effect";
import { HttpClient, HttpClientRequest, HttpClientResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { apiFindings } from "./api-oracle.ts";

/** @hime5 plover.harness.api-oracle.test.origin */
const ORIGIN = new URL("http://localhost:8787/");

/** @hime5 plover.harness.api-oracle.test.longest */
const LONGEST = 40;

/** @hime5 plover.harness.api-oracle.test.fresh-bodies */
const FRESH_BODIES = 20;

/** @hime5 plover.harness.api-oracle.test.seed */
const SEED = 7;

/** @hime5 plover.harness.api-oracle.test.args */
const Args = Schema.Struct({ text: Schema.NonEmptyString.check(Schema.isMaxCodePoints(LONGEST)) });

type Service = AppGraphOf["services"][number];

/** @hime5 plover.harness.api-oracle.test.save-note */
const SAVE_NOTE: Service = {
  key: "SaveNote",
  method: "POST",
  shape: "effect",
  access: "owner",
  args: { ...Schema.toJsonSchemaDocument(Args).schema },
  dataClasses: [],
  invalidates: [],
};

/** @hime5 plover.harness.api-oracle.test.watch-notes */
const WATCH_NOTES: Service = { ...SAVE_NOTE, key: "WatchNotes", method: "GET", shape: "stream" };

/** @hime5 plover.harness.api-oracle.test.problem */
const PROBLEM = { "content-type": "application/problem+json" };

const refused = (status: number): Response => new Response("{}", { status, headers: PROBLEM });

const graphOf = (service: Service): AppGraphOf => ({
  base: "/notes/",
  apps: [],
  services: [service],
  tables: [],
  destinations: { server: [], userSupplied: false },
  flags: [],
  optOut: {},
});

const brokenBy = (
  service: Service,
  answer: (request: Request) => Promise<Response>,
): Effect.Effect<readonly string[]> => {
  const client = HttpClient.make((request) =>
    HttpClientRequest.toWeb(request).pipe(
      Effect.flatMap((sent) => Effect.promise(() => answer(sent))),
      Effect.map((response) => HttpClientResponse.fromWeb(request, response)),
      Effect.orDie,
    ),
  );
  return apiFindings({ client, url: ORIGIN }, graphOf(service)).pipe(
    Random.withSeed(SEED),
    Effect.map((findings) =>
      pipe(
        findings,
        Arr.map(({ invariantId }) => invariantId),
        Arr.dedupe,
      ),
    ),
  );
};

const readArgs = Schema.decodeUnknownOption(Schema.fromJsonString(Args));

const isAccepted = (args: string): boolean => Option.isSome(readArgs(args));

/** @hime5 plover.harness.api-oracle.test.refusal */
interface Refusal {
  readonly status: number;
  readonly applies: (request: Request, args: string) => boolean;
}

/** @hime5 plover.harness.api-oracle.test.refusals */
const REFUSALS: readonly Refusal[] = [
  { status: 403, applies: ({ headers }) => headers.get("sec-fetch-site") === "cross-site" },
  { status: 400, applies: (_request, args) => !isAccepted(args) },
  { status: 401, applies: ({ url }) => new URL(url).hostname !== "localhost" },
];

const careful = (bodyOf: () => string): ((request: Request) => Promise<Response>) => {
  const sent = new Map<string, string>();
  const isRepeat = (request: Request, args: string): boolean => {
    const key = request.headers.get(IDEMPOTENCY_HEADER) ?? args;
    return sent.getOrInsert(key, args) !== args;
  };
  const refusals = [...REFUSALS, { status: 422, applies: isRepeat }];
  return (request) =>
    Effect.gen(function* answered() {
      const args = yield* Effect.promise(() => request.text());
      return pipe(
        refusals,
        Arr.findFirst(({ applies }) => applies(request, args)),
        Option.match({
          onNone: () => new Response(bodyOf()),
          onSome: ({ status }) => refused(status),
        }),
      );
    }).pipe(Effect.runPromise);
};

test("a service that answers everyone, ignores other sites and dies on input breaks its API invariants", () =>
  Effect.gen(function* found() {
    const broken = yield* brokenBy(SAVE_NOTE, () =>
      Promise.resolve(new Response("boom", { status: 500 })),
    );

    expect(broken).toStrictEqual([
      "plover:oracle/access",
      "plover:oracle/cross-site",
      "plover:oracle/invalid-input",
      "plover:oracle/defect",
    ]);
  }).pipe(Effect.runPromise));

test("a service that keeps every invariant has no findings, although its arguments have limits", () =>
  Effect.gen(function* found() {
    const broken = yield* brokenBy(
      SAVE_NOTE,
      careful(() => "saved"),
    );

    expect(broken).toStrictEqual([]);
  }).pipe(Effect.runPromise));

test("a command that answers a repeated key with something new breaks idempotency", () =>
  Effect.gen(function* found() {
    const bodies = Arr.makeBy(FRESH_BODIES, String);
    const broken = yield* brokenBy(
      SAVE_NOTE,
      careful(() => bodies.pop() ?? ""),
    );

    expect(broken).toStrictEqual(["plover:oracle/idempotency"]);
  }).pipe(Effect.runPromise));

const streamed = (defect: unknown): Response =>
  Response.json({ _tag: "Exit", exit: { _tag: "Failure", cause: [{ _tag: "Die", defect }] } });

test("a stream is called too: one that refuses visitors passes, and one that dies does not", () =>
  Effect.gen(function* found() {
    const guarded = yield* brokenBy(WATCH_NOTES, (request) => {
      if (new URL(request.url).hostname === "localhost") {
        return Promise.resolve(Response.json({ _tag: "Chunk", values: [] }));
      }
      return Promise.resolve(streamed(RefusedCall.make({ status: 401, detail: "Sign in" })));
    });
    const dying = yield* brokenBy(WATCH_NOTES, () =>
      Promise.resolve(streamed("Internal server error")),
    );

    expect(guarded).toStrictEqual([]);
    expect(dying).toStrictEqual(["plover:oracle/access", "plover:oracle/defect"]);
  }).pipe(Effect.runPromise));
