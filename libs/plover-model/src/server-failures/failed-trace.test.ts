import { Cause, Effect, Exit, Option, Stream } from "effect";
import { expect, test } from "vite-plus/test";

import { traceIdOf, tracedFailure, tracedStreamFailure } from "./failed-trace.ts";

const causeOf = <Value>(exit: Exit.Exit<Value, string>): Cause.Cause<string> =>
  Exit.match(exit, { onFailure: (cause) => cause, onSuccess: () => Cause.empty });

test("a failure in a span carries the span's trace id", () =>
  Effect.gen(function* traced() {
    const span = yield* Effect.currentSpan;
    const exit = yield* Effect.fail("lost").pipe(tracedFailure, Effect.exit);

    expect(traceIdOf(causeOf(exit))).toStrictEqual(Option.some(span.traceId));
  }).pipe(Effect.withSpan("failing"), Effect.runPromise));

test("a failing stream in a span carries the span's trace id", () =>
  Effect.gen(function* traced() {
    const span = yield* Effect.currentSpan;
    const exit = yield* Stream.fail("lost").pipe(tracedStreamFailure, Stream.runDrain, Effect.exit);

    expect(traceIdOf(causeOf(exit))).toStrictEqual(Option.some(span.traceId));
  }).pipe(Effect.withSpan("failing"), Effect.runPromise));

test("a failure outside any span carries no trace id", () =>
  Effect.gen(function* untraced() {
    const exit = yield* Effect.fail("lost").pipe(tracedFailure, Effect.exit);

    expect(traceIdOf(causeOf(exit))).toStrictEqual(Option.none());
  }).pipe(Effect.runPromise));

test("a defect keeps its trace id when it reaches a new cause", () =>
  Effect.gen(function* rewrapped() {
    const span = yield* Effect.currentSpan;
    const defect = new Error("lost");
    const exit = yield* Effect.die(defect).pipe(tracedFailure, Effect.exit);
    const kept = Exit.isFailure(exit) && traceIdOf(Cause.die(defect));

    expect(kept).toStrictEqual(Option.some(span.traceId));
  }).pipe(Effect.withSpan("failing"), Effect.runPromise));
