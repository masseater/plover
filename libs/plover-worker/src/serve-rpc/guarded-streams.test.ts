import { guarded, ownerAccess, publicAccess } from "@r_masseater/plover-model/access";
import { AuditSink } from "@r_masseater/plover-model/compliance";
import type { AuditEntry } from "@r_masseater/plover-model/compliance";
import { Greeter, Live, WATCHED, Watch, implementations } from "@r_masseater/plover-model/doubles";
import { remoteLayerAt } from "@r_masseater/plover-render/browser-remote";
import { Array as Arr, Effect, Exit, Layer, MutableRef, Option, Stream, pipe } from "effect";
import { FetchHttpClient, HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { servedLayer } from "#/guard-command/index.ts";
import { services } from "#/remotes/index.ts";

import { rpcLayer } from "./rpc-layer.ts";

/** @hime5 plover.guarded-streams.test.origin */
const ORIGIN = "https://app.example";

/** @hime5 plover.guarded-streams.test.entries */
const entries = MutableRef.make<readonly AuditEntry[]>([]);

/** @hime5 plover.guarded-streams.test.app */
const app = rpcLayer.pipe(
  Layer.provide(servedLayer),
  Layer.provide(implementations),
  Layer.provide(Layer.succeed(Greeter)({ name: "test" })),
  Layer.provide(
    Layer.succeed(AuditSink)((entry) =>
      Effect.sync(() => MutableRef.update(entries, Arr.append(entry))),
    ),
  ),
  Layer.orDie,
);

type Remote = Layer.Success<ReturnType<typeof remoteLayerAt>>;

const elementsOf = (key: string): Effect.Effect<readonly unknown[], never, Remote> =>
  Effect.gen(function* elements() {
    const service = yield* pipe(
      Arr.findFirst(services, (found) => found.key === key),
      Effect.fromOption,
      Effect.orDie,
    );
    const run = yield* service;
    const answer = run({}, Option.none());
    if (Stream.isStream(answer)) {
      return yield* answer.pipe(Stream.orDie, Stream.runCollect);
    }
    return [];
  });

const inBrowser = (key: string): Effect.Effect<Exit.Exit<readonly unknown[]>> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) =>
      Layer.build(remoteLayerAt(ORIGIN)).pipe(
        Effect.orDie,
        Effect.flatMap((remote) => Effect.provideContext(elementsOf(key), remote)),
        Effect.scoped,
        Effect.provideService(FetchHttpClient.Fetch, (input, init) =>
          handler(new Request(input, init)),
        ),
        Effect.exit,
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

const audits = (): readonly Pick<AuditEntry, "command" | "outcome">[] =>
  pipe(
    MutableRef.get(entries),
    Arr.map(({ command, outcome }) => ({ command, outcome })),
  );

test("a stream the caller may not read tells the browser to sign in, and a refused command is audited", () =>
  Effect.gen(function* refused() {
    MutableRef.set(entries, []);
    guarded(() => Live)(Live.key, { access: ownerAccess() });
    guarded(() => Watch)(Watch.key, { access: ownerAccess() });
    const live = yield* inBrowser(Live.key);
    const watched = yield* inBrowser(Watch.key);

    expect(String(live)).toContain("HTTP 401 Live");
    expect(String(watched)).toContain("HTTP 401 Watch");
    expect(audits()).toStrictEqual([{ command: Watch.key, outcome: "refused" }]);
  }).pipe(Effect.runPromise));

test("a command that answers with a stream is audited once the stream has ended", () =>
  Effect.gen(function* answered() {
    MutableRef.set(entries, []);
    guarded(() => Watch)(Watch.key, { access: publicAccess() });
    const watched = yield* inBrowser(Watch.key);

    expect(watched).toStrictEqual(Exit.succeed(WATCHED));
    expect(audits()).toStrictEqual([{ command: Watch.key, outcome: "succeeded" }]);
  }).pipe(Effect.runPromise));
