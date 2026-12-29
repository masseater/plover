import { makeD1 } from "@r_masseater/kelvorin";
import { drizzleD1Layer } from "@r_masseater/tarnivel";
import { Array as Arr, Context, Effect, Exit, Layer, pipe } from "effect";
import { TestClock } from "effect/testing";
import { expect, test } from "vite-plus/test";

import { atomicallyOnce } from "./once.ts";
import { ploverFlowSteps, ploverOnce } from "./plover.table.ts";

/** @hime5 plover.drizzle-d1.once.test.test-d1 */
const testD1 = makeD1({
  migrations: new URL("../../migrations/d1/", import.meta.url).href,
  tables: [],
});

class NotesDb extends Context.Service<NotesDb, Parameters<typeof atomicallyOnce>[0]>()(
  "@r_masseater/plover-worker/drizzle-d1/once.test/NotesDb",
) {}

/** @hime5 plover.drizzle-d1.once.test.step */
const STEP = { flow: "import", subject: "ann", step: 1 };

test("writes made under the id of a message happen once however often the message arrives", () =>
  Effect.gen(function* repeats() {
    const database = yield* testD1.database;
    const context = yield* Layer.build(drizzleD1Layer(NotesDb, database, {}));
    const drizzle = Context.get(context, NotesDb);
    const written = atomicallyOnce(drizzle)("notes/1", [
      drizzle.db.insert(ploverFlowSteps).values(STEP),
    ]);
    const answers = yield* Effect.all([written, written, written], { concurrency: "unbounded" });
    const broken = yield* atomicallyOnce(drizzle)("notes/2", [
      drizzle.db.insert(ploverFlowSteps).values(STEP),
    ]).pipe(Effect.exit);

    expect({
      written: pipe(answers, Arr.filter(Boolean)).length,
      broken: Exit.isFailure(broken),
      steps: yield* drizzle.db.select().from(ploverFlowSteps),
    }).toStrictEqual({ written: 1, broken: true, steps: [STEP] });
  }).pipe(Effect.scoped, Effect.runPromise));

test("a mark that has expired does not make a failed write look like one that already happened", () =>
  Effect.gen(function* expired() {
    const database = yield* testD1.database;
    const context = yield* Layer.build(drizzleD1Layer(NotesDb, database, {}));
    const drizzle = Context.get(context, NotesDb);
    yield* drizzle.db
      .insert(ploverOnce)
      .values({ mark: "notes/3", holder: "another", expiresAt: 0 });
    const step = drizzle.db.insert(ploverFlowSteps).values({ ...STEP, subject: "bob" });
    const failed = yield* atomicallyOnce(drizzle)("notes/3", [step, step]).pipe(Effect.exit);
    const written = yield* atomicallyOnce(drizzle)("notes/3", [step]);

    expect({ failed: Exit.isFailure(failed), written }).toStrictEqual({
      failed: true,
      written: true,
    });
  }).pipe(Effect.scoped, Effect.provide(TestClock.layer()), Effect.runPromise));
