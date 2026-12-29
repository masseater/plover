import { redactFailure } from "@r_masseater/plover-model/data-class";
import type { Implementation } from "@r_masseater/plover-model/remote-service";
import { RefusedCall } from "@r_masseater/plover-model/server-failures";
import { Effect, Option, Stream } from "effect";
import type { Cause, Schema } from "effect";

import { refusalAnswerOf } from "#/answer-problem/index.ts";
import { asStream, hideDefects, refusalOf } from "#/hide-defects/index.ts";
import type { Refusal } from "#/hide-defects/index.ts";

const refusedCall = (refusal: Refusal): Stream.Stream<never> => {
  const { status, detail } = refusalAnswerOf(refusal);
  return Stream.die(RefusedCall.make({ status, detail }));
};

const failed =
  <Failure>(schema: Schema.Codec<Failure, unknown>) =>
  (cause: Cause.Cause<Failure>): Stream.Stream<never, Failure> =>
    cause.pipe(
      Effect.failCause,
      hideDefects,
      Effect.flip,
      Effect.flatMap(redactFailure(schema)),
      Effect.flip,
      Stream.fromEffect,
    );

/** @internal */
export const streaming =
  <Failure>(schema: Schema.Codec<Failure, unknown>) =>
  <Value>(run: Implementation<Value, Failure>) =>
  (payload: unknown): Stream.Stream<Value, Failure> =>
    run(payload, Option.none()).pipe(
      asStream,
      Stream.catchCause((cause) =>
        cause.pipe(
          refusalOf,
          Option.match({ onNone: () => failed(schema)(cause), onSome: refusedCall }),
        ),
      ),
    );
