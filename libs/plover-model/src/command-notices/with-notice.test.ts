import { Array as Arr, Cause, Effect, Exit, Option, Stream, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { verbatim } from "#/i18n/index.ts";

import { CommandNotices, withNotice } from "./index.ts";
import type { CommandOutcome } from "./index.ts";

/** @hime5 plover.command-notices.test.saving */
interface Saving {
  toLayer: (
    build: (args: string) => Effect.Effect<number, string>,
  ) => (args: string) => Effect.Effect<number, string>;
}

const saving = (): Saving => ({ toLayer: (build) => build });

/** @hime5 plover.command-notices.test.untold */
const UNTOLD = "no words";

/** @hime5 plover.command-notices.test.saved */
const SAVED = 1;

const outcomesOf = (
  run: () => Effect.Effect<number, string>,
): Effect.Effect<readonly (readonly string[])[]> => {
  const told: CommandOutcome[] = [];
  const notices = CommandNotices.of({
    tell: (outcome) => Effect.sync(() => told.push(outcome)),
    told: Stream.empty,
  });
  const service = saving();
  withNotice("Save", service, {
    success: (title, count) => verbatim(`${String(title)} saved as ${String(count)}`),
    failure: (reason, title) => verbatim(`${String(title)} is ${String(reason)}`),
  });
  return service
    .toLayer(run)("milk")
    .pipe(
      Effect.exit,
      Effect.andThen(
        Effect.sync(() =>
          pipe(
            told,
            Arr.map(({ _tag: tag, text }) => [tag, Option.getOrElse(text, () => UNTOLD)]),
          ),
        ),
      ),
      Effect.withSpan("Save"),
      Effect.provideService(CommandNotices, notices),
    );
};

test("a command that ends tells its outcome once, and one that is stopped tells nothing", () =>
  Effect.gen(function* told() {
    const outcomes = yield* Effect.all(
      [
        outcomesOf(() => Effect.succeed(SAVED)),
        outcomesOf(() => Effect.fail("full")),
        outcomesOf(() => Effect.die(new Error("down"))),
        outcomesOf(() => Effect.interrupt),
      ],
      { concurrency: 1 },
    );

    expect(outcomes).toStrictEqual([
      [["Succeeded", verbatim("milk saved as 1")]],
      [["Failed", verbatim("milk is full")]],
      [["Failed", UNTOLD]],
      [],
    ]);
  }).pipe(Effect.runPromise));

/** @hime5 plover.command-notices.test.down */
const down = Effect.die(new Error("down"));

/** @hime5 plover.command-notices.test.silent */
const silent = CommandNotices.of({ tell: () => Effect.void, told: Stream.empty });

const hasCrashed = <Failure>(ran: Effect.Effect<number, Failure>): Effect.Effect<boolean> =>
  ran.pipe(
    Effect.exit,
    Effect.map(Exit.match({ onSuccess: () => false, onFailure: Cause.hasDies })),
  );

test("a defect of a command only stops the command on a page, and stays a defect on the Worker", () =>
  Effect.gen(function* stopped() {
    const service = saving();
    withNotice("Save", service, { success: "none" });
    const saved = service.toLayer(() => down)("milk");

    expect([
      yield* hasCrashed(saved),
      yield* saved.pipe(Effect.provideService(CommandNotices, silent), hasCrashed),
    ]).toStrictEqual([true, false]);
  }).pipe(Effect.runPromise));
