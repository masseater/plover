import { AccessDenied } from "@r_masseater/plover-model/access.ts";
import { Fire } from "@r_masseater/plover-model/doubles/index.ts";
import { LimitExceeded } from "@r_masseater/plover-model/limit-errors.ts";
import { DateTime, Effect, Exit, Option, Schema, String as Str } from "effect";
import { Component } from "effect/ui";
import { expect, test } from "vite-plus/test";

import { recordedAs, repeated } from "./command-record.ts";
import type { CommandService } from "./command-record.ts";
import { INTERNAL } from "./defects.ts";
import { RepeatRefused } from "./repeat-refused.ts";

/** @hime5 plover.command-record.test.booked */
const Booked = Schema.Struct({ at: Schema.DateTimeUtcFromString, seats: Schema.Finite });

/** @hime5 plover.command-record.test.book */
const book: CommandService<typeof Booked.Type, string> = {
  key: "seats/Book",
  args: Schema.Unknown,
  success: Booked,
  error: Schema.String,
};

/** @hime5 plover.command-record.test.fire */
const fire = {
  key: Fire.key,
  args: Schema.Unknown,
  success: Fire.success,
  error: Schema.Never,
};

/** @hime5 plover.command-record.test.digest */
const DIGEST = "the digest of the arguments";

const againOf =
  <Value, Failure>(service: CommandService<Value, Failure>, digest = DIGEST) =>
  (exit: Exit.Exit<Value, Failure>): Effect.Effect<Exit.Exit<Value, Failure>> =>
    exit.pipe(
      recordedAs(service, DIGEST),
      Effect.map(Option.getOrThrow),
      Effect.flatMap(repeated(service, digest)),
      Effect.exit,
    );

/** @hime5 plover.command-record.test.ended */
const ENDED = {
  succeeded: Exit.succeed({ at: DateTime.makeUnsafe("2026-12-24T00:00:00.000Z"), seats: 2 }),
  failed: Exit.fail("sold out"),
  denied: Exit.die(AccessDenied.make({ verdict: "forbidden" })),
  late: Exit.die(LimitExceeded.make({ kind: "time" })),
  died: Exit.die("the password"),
};

test("a repeat of a command ends the way its run ended, and is not told what a defect said", () =>
  Effect.gen(function* repeats() {
    const again = yield* Effect.all(
      {
        succeeded: againOf(book)(ENDED.succeeded),
        failed: againOf(book)(ENDED.failed),
        denied: againOf(book)(ENDED.denied),
        late: againOf(book)(ENDED.late),
        silent: againOf(fire)(Exit.succeed(Component.noop)),
        died: againOf(book)(ENDED.died),
        changed: againOf(book, "another digest")(ENDED.succeeded),
      },
      { concurrency: 1 },
    );

    expect(again).toStrictEqual({
      ...ENDED,
      silent: Exit.succeed(Component.noop),
      died: Exit.die(INTERNAL),
      changed: Exit.die(RepeatRefused.make({ reason: "mismatch" })),
    });
  }).pipe(Effect.runPromise));

/** @hime5 plover.command-record.test.two-million */
const TWO_MILLION = 2_000_000;

test("an answer too large to keep is not given again, and the repeat says so", () =>
  Effect.gen(function* large() {
    const again = yield* againOf(book)(Exit.fail(Str.repeat(TWO_MILLION)("a")));

    expect(again).toStrictEqual(Exit.die(RepeatRefused.make({ reason: "unrepeatable" })));
  }).pipe(Effect.runPromise));
