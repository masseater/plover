import { guarded, ownerAccess, publicAccess } from "@r_masseater/plover-model/access.ts";
import { AuditSink } from "@r_masseater/plover-model/compliance/index.ts";
import type { AuditEntry } from "@r_masseater/plover-model/compliance/index.ts";
import { Add, Greeter, Probe, implementations } from "@r_masseater/plover-model/doubles/index.ts";
import { Array as Arr, Effect, Layer, MutableRef, pipe } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { servedLayer } from "#/guard-command/index.ts";
import { identified } from "#/identify-request/index.ts";

import { restLayer } from "./rest-layer.ts";

type Sink = typeof AuditSink.Service;

/** @hime5 plover.serve-worker.audit.test.entries */
const entries = MutableRef.make<readonly AuditEntry[]>([]);

const keeping: Sink = (entry) => Effect.sync(() => MutableRef.update(entries, Arr.append(entry)));

const appWith = (sink: Sink): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  Layer.mergeAll(restLayer, HttpRouter.middleware(identified, { global: true })).pipe(
    Layer.provide(servedLayer),
    Layer.provide(implementations),
    Layer.provide(Layer.succeed(Greeter)({ name: "test" })),
    Layer.provide(Layer.succeed(AuditSink)(sink)),
    Layer.orDie,
  );

const answeredBy = (sink: Sink, request: Request): Effect.Effect<Response> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(appWith(sink), { disableLogger: true })),
    ({ handler }) => Effect.promise(() => handler(request)),
    ({ dispose }) => Effect.promise(dispose),
  );

const addFrom = (address: string): Request =>
  new Request(`http://app.example/_api/${Add.key}`, {
    method: "POST",
    headers: {
      host: "app.example",
      "content-type": "application/json",
      "cf-connecting-ip": address,
    },
    body: '{"title":"milk"}',
  });

/** @hime5 plover.serve-worker.audit.test.sinks */
const BROKEN_SINKS = {
  dies: () => Effect.die("the audit log is full"),
} as const;

test("a command that succeeded answers so even when its audit entry cannot be written", () =>
  Effect.gen(function* broken() {
    guarded(() => Add)(Add.key, { access: publicAccess() });
    const answer = yield* answeredBy(BROKEN_SINKS.dies, addFrom("192.0.2.20"));

    expect({ status: answer.status }).toStrictEqual({ status: 200 });
  }).pipe(Effect.runPromise));

const outcomes = (): readonly Pick<AuditEntry, "actor" | "command" | "outcome">[] =>
  pipe(
    MutableRef.get(entries),
    Arr.map(({ actor, command, outcome }) => ({ actor, command, outcome })),
  );

test("a refused command is audited once a minute for each client, and a refused query is not", () =>
  Effect.gen(function* refused() {
    guarded(() => Add)(Add.key, { access: ownerAccess() });
    guarded(() => Probe)(Probe.key, { access: ownerAccess() });
    MutableRef.set(entries, []);
    const query = new Request(`http://app.example/_api/${Probe.key}?args={"mode":"ok"}`, {
      headers: { host: "app.example" },
    });
    const sent = [addFrom("192.0.2.21"), addFrom("192.0.2.21"), addFrom("192.0.2.22"), query];
    const answers = yield* Effect.forEach(sent, (request) => answeredBy(keeping, request), {
      concurrency: 1,
    });
    const statuses = pipe(
      answers,
      Arr.map(({ status }) => status),
      Arr.dedupe,
    );

    expect({ statuses, outcomes: outcomes() }).toMatchObject({
      statuses: { 0: 401, length: 1 },
      outcomes: [
        { actor: "anonymous", command: Add.key, outcome: "refused" },
        { actor: "anonymous", command: Add.key, outcome: "refused" },
      ],
    });
  }).pipe(Effect.runPromise));
