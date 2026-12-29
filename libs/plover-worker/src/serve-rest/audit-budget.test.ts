import { makeD1 } from "@r_masseater/kelvorin";
import { guarded, publicAccess } from "@r_masseater/plover-model/access.ts";
import { Add, Greeter, implementations } from "@r_masseater/plover-model/doubles/index.ts";
import { Context, Effect, Layer, Option } from "effect";
import { HttpRouter } from "effect/http";
import { expect, test } from "vite-plus/test";

import { scopedD1Layer } from "#/drizzle-d1/index.ts";
import type { ScopedD1 } from "#/drizzle-d1/index.ts";
import { servedLayer } from "#/guard-command/index.ts";
import { identified } from "#/identify-request/index.ts";

import { restLayer } from "./rest-layer.ts";

/** @hime5 plover.audit-budget.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: ["plover_audit_log"],
});

class AuditDb extends Context.Service<AuditDb, ScopedD1>()(
  "@r_masseater/plover-worker/serve-rest/audit-budget.test/AuditDb",
) {}

type Database = Effect.Success<typeof testD1.database>;

const auditedIn = (database: Database): Layer.Layer<never> =>
  scopedD1Layer(AuditDb, {
    binding: database,
    config: {},
    lifecycle: {
      exportData: () => Effect.succeed({}),
      eraseData: () => Effect.void,
      purgeAfterDays: 30,
    },
    login: Option.none(),
  });

const appOn = (database: Database): Layer.Layer<never, never, HttpRouter.HttpRouter> =>
  Layer.mergeAll(restLayer, HttpRouter.middleware(identified, { global: true })).pipe(
    Layer.provide(servedLayer),
    Layer.provide(implementations),
    Layer.provide(Layer.succeed(Greeter)({ name: "test" })),
    Layer.provide(auditedIn(database)),
    Layer.orDie,
  );

const added = (database: Database): Effect.Effect<Response> =>
  Effect.acquireUseRelease(
    Effect.sync(() => HttpRouter.toWebHandler(appOn(database), { disableLogger: true })),
    ({ handler }) =>
      Effect.promise(() =>
        handler(
          new Request(`http://app.example/_api/${Add.key}`, {
            method: "POST",
            headers: { host: "app.example", "content-type": "application/json" },
            body: '{"title":"a"}',
          }),
        ),
      ),
    ({ dispose }) => Effect.promise(dispose),
  );

/** @hime5 plover.audit-budget.test.ok */
const OK = 200;

test("a command that used up its query budget still answers and is still written to the audit log", () =>
  Effect.gen(function* spent() {
    guarded(() => Add)(Add.key, { access: publicAccess(), limits: { maxQueries: 0 } });
    const database = yield* testD1.database;
    const answer = yield* added(database);
    const { results } = yield* Effect.promise(() =>
      database.prepare("SELECT command, outcome FROM plover_audit_log").all(),
    );

    expect({ status: answer.status, results }).toStrictEqual({
      status: OK,
      results: [{ command: Add.key, outcome: "succeeded" }],
    });
  }).pipe(Effect.runPromise));
