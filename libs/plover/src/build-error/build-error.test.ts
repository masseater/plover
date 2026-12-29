import { Effect, Schema, String as Str } from "effect";
import { expect, test } from "vite-plus/test";

import { PloverDiagnostic, checkReport } from "./build-error.ts";

/** @hime5 plover.build-error.test.check */
const CHECK = {
  invariantId: "plover:example",
  contract: "every page names its language",
  fix: '<html lang="ja">',
};

const decodeLine = Schema.decodeUnknownEffect(Schema.fromJsonString(PloverDiagnostic));

test("each problem becomes one JSON line that names the invariant, the place, the contract and a fix", () =>
  Effect.gen(function* reported() {
    const report = checkReport(CHECK, "dist/client/index.html")(["no lang", "empty lang"]);
    const lines = yield* Effect.forEach(Str.split(report, "\n"), (line) => decodeLine(line), {
      concurrency: 1,
    });

    expect(lines).toStrictEqual([
      {
        invariantId: "plover:example",
        file: "dist/client/index.html",
        line: 1,
        column: 1,
        problem: "no lang",
        expectedContract: "every page names its language",
        fixExample: '<html lang="ja">',
      },
      {
        invariantId: "plover:example",
        file: "dist/client/index.html",
        line: 1,
        column: 1,
        problem: "empty lang",
        expectedContract: "every page names its language",
        fixExample: '<html lang="ja">',
      },
    ]);
  }).pipe(Effect.runPromise));
