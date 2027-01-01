import { Array as Arr, Effect, pipe } from "effect";
import { expect, test } from "vite-plus/test";

import { shownGate } from "./shown-only.ts";
import { findingsIn } from "./source-gate.ts";

/** @hime5 plover.shown-only.test.file */
const FILE = "/app/src/pages/todos/ui/todos-page.ts";

const used = (codes: readonly string[]): Effect.Effect<readonly boolean[]> =>
  Effect.all(
    pipe(
      codes,
      Arr.map((code) =>
        findingsIn(shownGate, FILE, code).pipe(Effect.map(Arr.isReadonlyArrayNonEmpty)),
      ),
    ),
    { concurrency: "unbounded" },
  );

test("a value import of AsyncResult is found", () =>
  Effect.gen(function* found() {
    const results = yield* used([
      'import { AsyncResult } from "effect/reactivity";',
      'import * as AsyncResult from "effect/reactivity/AsyncResult";',
    ]);

    expect(results).toStrictEqual([true, true]);
  }).pipe(Effect.runPromise));

test("a type import of AsyncResult and other imports pass", () =>
  Effect.gen(function* passed() {
    const results = yield* used([
      'import type { AsyncResult } from "effect/reactivity";',
      'import { type AsyncResult, Atom } from "effect/reactivity";',
      'import { Reactivity } from "effect/reactivity";',
    ]);

    expect(results).toStrictEqual([false, false, false]);
  }).pipe(Effect.runPromise));
