import { VersionConflict } from "@r_masseater/plover-model/conflict.ts";
import { PiiString } from "@r_masseater/plover-model/data-class.ts";
import { Effect, Schema } from "effect";
import { HttpServerResponse } from "effect/http";
import { expect, test } from "vite-plus/test";

import { rejectionAnswer } from "./problem-details.ts";

const taggedError = Schema.TaggedError;

class Taken extends taggedError<Taken, { readonly brand: unique symbol }>()(
  "Taken",
  { email: PiiString },
  { identifier: "Taken" },
) {}

/** @hime5 plover.problem-details.test.failure */
const Failure = Schema.Union([Taken, VersionConflict]);

const answered = (
  error: typeof Failure.Type,
): Effect.Effect<Readonly<{ status: number; body: unknown }>> =>
  rejectionAnswer(
    Failure,
    "/_api/Save",
  )(error).pipe(
    Effect.map(HttpServerResponse.toWeb),
    Effect.flatMap((web) =>
      Effect.promise(() => web.json()).pipe(Effect.map((body) => ({ status: web.status, body }))),
    ),
  );

test("a stale version answers 409 and a typed failure answers 422 with its pii fields redacted", () =>
  Effect.gen(function* rejected() {
    const stale = yield* answered(VersionConflict.make({ expected: 1, current: 2 }));
    const taken = yield* answered(Taken.make({ email: "ann@example.com" }));

    expect(stale).toMatchObject({
      status: 409,
      body: { status: 409, failure: { _tag: "VersionConflict", expected: 1, current: 2 } },
    });
    expect(taken).toMatchObject({
      status: 422,
      body: { status: 422, failure: { _tag: "Taken", email: "[REDACTED]" } },
    });
  }).pipe(Effect.runPromise));
