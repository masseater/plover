import { layer as nodeServices } from "@effect/platform-node/NodeServices";
import { makeD1 } from "@r_masseater/kelvorin";
import { AuthorizedPrincipal, Principals } from "@r_masseater/plover-model/access.ts";
import { Context, Effect, Layer, Option } from "effect";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { scopedD1Layer } from "./scoped.ts";
import type { ScopedD1, ScopedD1Options } from "./scoped.ts";

const { withLoginTables, withRows } = ploverLoginTables;

/** @hime5 plover.login-erased.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: [],
});

class PeopleDb extends Context.Service<PeopleDb, ScopedD1>()(
  "@r_masseater/plover-worker/drizzle-d1/login-erased.test/PeopleDb",
) {}

/** @hime5 plover.login-erased.test.rows */
const ROWS = [
  `INSERT INTO "user" VALUES ('ann', 'Ann', 'ann@example.com', 1, NULL, '2026', '2026'), ('bob', 'Bob', 'bob@example.com', 1, NULL, '2026', '2026')`,
  `INSERT INTO "session" VALUES ('s1', '2027', 't1', '2026', '2026', '192.0.2.1', 'browser', 'ann'), ('s2', '2027', 't2', '2026', '2026', '192.0.2.2', 'browser', 'bob')`,
  `INSERT INTO "verification" VALUES ('v1', 'link', 'ann@example.com', '1970-01-01T00:10:00.000Z', '1970', '1970'), ('v2', 'link', 'bob@example.com', '1970-03-01T00:00:00.000Z', '1970', '1970')`,
];

/** @hime5 plover.login-erased.test.kept */
const KEPT =
  'SELECT email AS kept FROM "user" UNION ALL SELECT userId FROM "session" UNION ALL SELECT value FROM "verification"';

/** @hime5 plover.login-erased.test.lifecycle */
const lifecycle: ScopedD1Options["lifecycle"] = {
  exportData: () => Effect.succeed({}),
  eraseData: () => Effect.void,
  purgeAfterDays: 30,
};

/** @hime5 plover.login-erased.test.ann */
const ANN = Principals.cases.Owner.make({ via: "login", user: "ann" });

/** @hime5 plover.login-erased.test.with-people */
const withPeople = testD1.database.pipe(
  Effect.tap(withLoginTables),
  Effect.tap((database) => withRows(database, ROWS)),
);

test("a purge also takes the person out of the login, with their sessions and the links they were sent", () =>
  Effect.gen(function* purges() {
    const database = yield* withPeople;
    const login = Option.some(database);
    const layer = scopedD1Layer(PeopleDb, { binding: database, config: {}, lifecycle, login });
    const context = yield* Layer.build(layer);
    const people = Context.get(context, PeopleDb);
    yield* people.requestErasure.pipe(Effect.provideService(AuthorizedPrincipal, Option.some(ANN)));
    yield* TestClock.adjust("31 days");
    yield* people.purgeDue;
    const { results } = yield* Effect.promise(() => database.prepare(KEPT).all());

    expect(results).toStrictEqual([
      { kept: "bob@example.com" },
      { kept: "bob" },
      { kept: "bob@example.com" },
    ]);
  }).pipe(Effect.provide([TestClock.layer(), nodeServices]), Effect.scoped, Effect.runPromise));
