import { Effect } from "effect";
import { expect, test } from "vite-plus/test";

import { decisionOn } from "./decided.ts";

test("an app either names a sign-in page or opts out of login, and never both", () =>
  Effect.gen(function* decisions() {
    const choices = [
      { signsIn: true, isOut: false },
      { signsIn: false, isOut: true },
      { signsIn: true, isOut: true },
      { signsIn: false, isOut: false },
    ];
    const answers = yield* Effect.forEach(
      choices,
      (choice) =>
        decisionOn(choice).pipe(
          Effect.as("fine"),
          Effect.catch(({ message }) => Effect.succeed(message)),
        ),
      { concurrency: 1 },
    );

    expect(answers).toStrictEqual([
      "fine",
      "fine",
      expect.stringContaining("[plover/login/opted-out]"),
      expect.stringContaining("[plover/login/undecided]"),
    ]);
  }).pipe(Effect.runPromise));
