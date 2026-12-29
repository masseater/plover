import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { makeD1 } from "./d1.ts";

/** @hime5 kelvorin.d1.test.migrations */
const MIGRATIONS = new URL("./fixtures/linked-migrations/", import.meta.url).href;

/** @hime5 kelvorin.d1.test.none */
const NONE = 0;

/** @hime5 kelvorin.d1.test.linked */
const linked = makeD1({ migrations: MIGRATIONS, tables: ["customers", "order"] });

test("the reset empties tables that refer to each other, in any order and with any name", () =>
  Effect.gen(function* emptied() {
    const database = yield* linked.database;
    yield* Effect.promise(() =>
      database.batch([
        database.prepare("INSERT INTO customers (id) VALUES (1)"),
        database.prepare('INSERT INTO "order" (id, customer_id) VALUES (1, 1)'),
      ]),
    );

    yield* linked.resetDatabase;

    const count = yield* Effect.promise(() =>
      database
        .prepare('SELECT (SELECT count(*) FROM customers) + (SELECT count(*) FROM "order") AS n')
        .first<number>("n"),
    );

    expect(count).toBe(NONE);
  }).pipe(Effect.runPromise));
