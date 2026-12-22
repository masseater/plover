import { ownerAccess, publicAccess, guarded } from "@r_masseater/plover-model/access.ts";
import { AuditSink } from "@r_masseater/plover-model/compliance/index.ts";
import type { AuditEntry } from "@r_masseater/plover-model/compliance/index.ts";
import {
  Add,
  Catalog,
  Greeter,
  Probe,
  implementations,
} from "@r_masseater/plover-model/doubles/index.ts";
import { Array as Arr, Effect, Layer, MutableRef, Option, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { servedLayer } from "./guarded-services.ts";
import { principalLayer } from "./principal-layer.ts";
import { restLayer } from "./rest-layer.ts";

/** @hime5 plover.guarded-services.test.unauthorized */
const UNAUTHORIZED = 401;

/** @hime5 plover.guarded-services.test.ok */
const OK = 200;

/** @hime5 plover.guarded-services.test.audited */
const auditedEntries = MutableRef.make<readonly AuditEntry[]>([]);

/** @hime5 plover.guarded-services.test.app */
const app = Layer.mergeAll(restLayer, principalLayer).pipe(
  Layer.provide(servedLayer),
  Layer.provide(implementations),
  Layer.provide(Layer.succeed(Greeter)({ name: "test" })),
  Layer.provide(
    Layer.succeed(AuditSink)((entry) =>
      Effect.sync(() => MutableRef.update(auditedEntries, Arr.append(entry))),
    ),
  ),
);

/** @hime5 plover.guarded-services.test.problem */
const Problem = Schema.fromJsonString(
  Schema.Struct({ status: Schema.Finite, title: Schema.String, instance: Schema.String }),
);

const handled = (request: Request): Effect.Effect<Response> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(app, { disableLogger: true })),
    ({ handler }) => Effect.promise(() => handler(request)),
    ({ dispose }) => Effect.promise(dispose),
  );

/** @hime5 plover.guarded-services.test.call */
interface Call {
  readonly host: string;
  readonly key: string;
  readonly args: string;
  readonly headers?: Readonly<Record<string, string>>;
}

const answer = ({ host, key, args, headers = {} }: Call): Effect.Effect<Response> =>
  handled(
    new Request(`http://${host}/_api/${key}?${new URLSearchParams({ args })}`, {
      headers: { host, ...headers },
    }),
  );

const problemOf = (response: Response): Effect.Effect<Option.Option<typeof Problem.Type>> =>
  Effect.promise(() => response.text()).pipe(Effect.map(Schema.decodeOption(Problem)));

test("an owner-only service asks a visitor to sign in with a 401 problem, and a public one answers anyone", () =>
  Effect.gen(function* access() {
    guarded(() => Probe)(Probe.key, { access: ownerAccess() });
    guarded(() => Catalog)(Catalog.key, { access: publicAccess() });

    const visitor = yield* answer({ host: "app.example", key: Probe.key, args: '{"mode":"ok"}' });
    const problem = yield* problemOf(visitor);
    const owner = yield* answer({ host: "localhost", key: Probe.key, args: '{"mode":"ok"}' });
    const open = yield* answer({ host: "app.example", key: Catalog.key, args: '{"shelf":"a"}' });

    expect({
      visitor: visitor.status,
      type: visitor.headers.get("content-type"),
      owner: owner.status,
      open: open.status,
    }).toStrictEqual({
      visitor: UNAUTHORIZED,
      type: "application/problem+json",
      owner: OK,
      open: OK,
    });
    expect(problem).toStrictEqual(
      Option.some({ status: UNAUTHORIZED, title: "Unauthorized", instance: `/_api/${Probe.key}` }),
    );
  }).pipe(Effect.runPromise));

/** @hime5 plover.guarded-services.test.too-many */
const TOO_MANY = 429;

/** @hime5 plover.guarded-services.test.gateway-timeout */
const GATEWAY_TIMEOUT = 504;

/** @hime5 plover.guarded-services.test.internal */
const INTERNAL = 500;

/** @hime5 plover.guarded-services.test.too-large */
const TOO_LARGE = 413;

/** @hime5 plover.guarded-services.test.small-body */
const SMALL_BODY = 16;

test("a client over a service's rate limit gets 429 with Retry-After until the window ends", () =>
  Effect.gen(function* rate() {
    guarded(() => Catalog)(Catalog.key, {
      access: publicAccess(),
      limits: { rateLimit: { requests: 1, window: "1 minute" } },
    });
    const client = { "cf-connecting-ip": "192.0.2.7" };

    const first = yield* answer({
      host: "app.example",
      key: Catalog.key,
      args: '{"shelf":"a"}',
      headers: client,
    });
    const second = yield* answer({
      host: "app.example",
      key: Catalog.key,
      args: '{"shelf":"a"}',
      headers: client,
    });
    const other = yield* answer({
      host: "app.example",
      key: Catalog.key,
      args: '{"shelf":"a"}',
      headers: { "cf-connecting-ip": "192.0.2.8" },
    });

    expect([first.status, second.status, other.status]).toStrictEqual([OK, TOO_MANY, OK]);
    expect(second.headers.get("retry-after")).toMatch(/^[1-9]\d*$/u);
  }).pipe(Effect.runPromise));

test("a request that arrives at a local host, such as the build prerendering every page, is not rate limited", () =>
  Effect.gen(function* local() {
    guarded(() => Catalog)(Catalog.key, {
      access: publicAccess(),
      limits: { rateLimit: { requests: 1, window: "1 minute" } },
    });
    const call = answer({
      host: "127.0.0.1",
      key: Catalog.key,
      args: '{"shelf":"a"}',
      headers: { "cf-connecting-ip": "127.0.0.1" },
    });

    const statuses = yield* Effect.forEach([call, call, call], (sent) => sent, {
      concurrency: 1,
    }).pipe(Effect.map(Arr.map((response) => response.status)));

    expect(statuses).toStrictEqual([OK, OK, OK]);
  }).pipe(Effect.runPromise));

test("a service that runs past its timeout answers 504, and a list over maxItems is a defect", () =>
  Effect.gen(function* bounded() {
    guarded(() => Probe)(Probe.key, { access: publicAccess(), limits: { timeout: "20 millis" } });
    guarded(() => Catalog)(Catalog.key, { access: publicAccess(), maxItems: 1 });

    const slow = yield* answer({ host: "app.example", key: Probe.key, args: '{"mode":"slow"}' });
    const long = yield* answer({ host: "app.example", key: Catalog.key, args: '{"shelf":"b"}' });

    expect([slow.status, long.status]).toStrictEqual([GATEWAY_TIMEOUT, INTERNAL]);
  }).pipe(Effect.runPromise));

test("a command body over the service's byte limit is refused with 413 before it is read", () =>
  Effect.gen(function* large() {
    guarded(() => Add)(Add.key, { access: publicAccess(), limits: { maxBodyBytes: SMALL_BODY } });

    const declared = yield* handled(
      new Request(`http://app.example/_api/${Add.key}`, {
        method: "POST",
        headers: { host: "app.example", "content-type": "application/json" },
        body: '{"title":"a title longer than the limit"}',
      }),
    );

    expect(declared.status).toBe(TOO_LARGE);
  }).pipe(Effect.runPromise));

/** @hime5 plover.guarded-services.test.mismatch */
const MISMATCH = 422;

const posted = (title: string, key: string): Effect.Effect<Response> =>
  handled(
    new Request(`http://app.example/_api/${Add.key}`, {
      method: "POST",
      headers: { host: "app.example", "content-type": "application/json", "idempotency-key": key },
      body: `{"title":"${title}"}`,
    }),
  );

test("a command sent again with the same Idempotency-Key gets the first answer instead of running twice", () =>
  Effect.gen(function* once() {
    guarded(() => Add)(Add.key, { access: publicAccess() });

    const first = yield* posted("milk", "call-1");
    const again = yield* posted("milk", "call-1");
    const other = yield* posted("eggs", "call-1");
    const firstBody = yield* Effect.promise(() => first.text());
    const againBody = yield* Effect.promise(() => again.text());

    expect({
      statuses: [first.status, again.status, other.status],
      replayed: [
        first.headers.has("idempotent-replayed"),
        again.headers.get("idempotent-replayed"),
      ],
      same: firstBody === againBody,
    }).toStrictEqual({
      statuses: [OK, OK, MISMATCH],
      replayed: [false, "true"],
      same: true,
    });
  }).pipe(Effect.runPromise));

test("every finished command leaves an audit entry with its caller, redacted args and outcome", () =>
  Effect.gen(function* audit() {
    guarded(() => Add)(Add.key, { access: publicAccess() });
    MutableRef.set(auditedEntries, []);

    yield* posted("bread", "call-audit");
    yield* answer({ host: "app.example", key: Catalog.key, args: '{"shelf":"a"}' });

    expect(
      Arr.map(MutableRef.get(auditedEntries), ({ actor, command, args, outcome }) => ({
        actor,
        command,
        args,
        outcome,
      })),
    ).toStrictEqual([
      { actor: "anonymous", command: Add.key, args: { title: "bread" }, outcome: "succeeded" },
    ]);
  }).pipe(Effect.runPromise));
