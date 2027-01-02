import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { makeD1 } from "./d1.ts";

/** @hime5 kelvorin.d1.test.migrations */
const MIGRATIONS = new URL("./fixtures/linked-migrations/", import.meta.url).href;

/** @hime5 kelvorin.d1.test.no-amount */
const NO_AMOUNT = 0;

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

    expect(count).toBe(NO_AMOUNT);
  }).pipe(Effect.runPromise));

/** @hime5 kelvorin.d1.test.bytes */
const BYTES = new TextEncoder().encode("\0é");

/** @hime5 kelvorin.d1.test.kept-out */
const KEPT_OUT = 9;

test("a batch keeps the bytes of its values and undoes every statement when one fails", () =>
  Effect.gen(function* batched() {
    const database = yield* linked.database;
    const read = yield* Effect.promise(() =>
      database.batch([database.prepare("SELECT hex(?) AS written").bind(BYTES)]),
    );
    const failure = yield* Effect.tryPromise({
      try: () =>
        database.batch([
          database.prepare("INSERT INTO customers (id) VALUES (?)").bind(KEPT_OUT),
          database.prepare("INSERT INTO missing (id) VALUES (1)"),
        ]),
      catch: String,
    }).pipe(Effect.flip);
    const left = yield* Effect.promise(() =>
      database
        .prepare("SELECT count(*) AS n FROM customers WHERE id = ?")
        .bind(KEPT_OUT)
        .first<number>("n"),
    );

    expect(read).toMatchObject([{ results: [{ written: "00C3A9" }] }]);
    expect(failure).toContain("no such table: missing");
    expect(left).toBe(NO_AMOUNT);
  }).pipe(Effect.runPromise));
